'use client';

import { useEffect, useRef } from 'react';

/**
 * NeuralNoise — WebGL shader background.
 *
 * Renders a fixed, full-viewport canvas painting an animated "neural" noise
 * pattern that reacts to the pointer. Used as the ambient animated backdrop
 * for the Global Travel Dashboard — subtle via opacity + warm amber tint.
 *
 * ── Performance design (mobile-first, zero visual change) ──────────────
 * 1. MOBILE LITE (touch devices): the shader draws ONE static frame and
 *    never runs an animation loop — the GPU is completely idle afterwards.
 *    The pattern animates glacially (speed ≈ 0.0008), so a frozen frame is
 *    visually indistinguishable from the animation, while removing the
 *    single largest continuous GPU cost on phones (fullscreen fragment
 *    shading every frame) AND making the frosted-glass bars trivially
 *    cheap to composite while scrolling (nothing moves behind them).
 * 2. Desktop: loop throttled to ~30fps with stable effect deps. The `color`
 *    prop flows through a ref + a uniform-update effect, so parent
 *    re-renders never re-init the shader or leak loops (the original bug:
 *    the inline array prop changed identity every render and each re-init
 *    leaked another never-cancelled rAF loop drawing the fullscreen shader).
 * 3. Resolution cap: phones render at ≤1× CSS pixels, desktops at ≤1.5×.
 *    The noise is a smooth low-frequency pattern — the upscale is
 *    indistinguishable while cutting fragment work by 2–4×.
 * 4. GL context hints: `powerPreference: 'low-power'` + `antialias: false`
 *    (a fullscreen quad has no geometry edges — MSAA is useless here).
 * 5. Debounced resize: mobile URL bars fire resize during scroll.
 */

/** Target frame rate for the ambient animation (desktop only). */
const TARGET_FPS = 30;
const FRAME_BUDGET_MS = 1000 / TARGET_FPS;

/** Coarse pointer = touch-primary device (phones/tablets). */
function isCoarsePointer(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}

export function NeuralNoise({
  color = [0.9, 0.2, 0.4],
  opacity = 0.95,
  speed = 0.001,
}: {
  color?: [number, number, number];
  opacity?: number;
  speed?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointer = useRef({ x: 0, y: 0, tX: 0, tY: 0 });
  const glRef = useRef<WebGLRenderingContext | null>(null);
  const uniformsRef = useRef<Record<string, WebGLUniformLocation | null>>({});
  const rafRef = useRef(0);
  const lastDrawRef = useRef(0);
  // Latest colour, read inside effects without re-triggering them.
  const colorRef = useRef(color);
  colorRef.current = color;

  // --- Helper functions (declared before useEffect to avoid forward-ref lint) ---
  const initShader = (): WebGLRenderingContext | null => {
    const vsSource = `
      precision mediump float;
      varying vec2 vUv;
      attribute vec2 a_position;
      void main() {
        vUv = 0.5 * (a_position + 1.0);
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `;
    const fsSource = `
      precision mediump float;
      varying vec2 vUv;
      uniform float u_time;
      uniform float u_ratio;
      uniform vec2 u_pointer_position;
      uniform vec3 u_color;
      uniform float u_speed;
      vec2 rotate(vec2 uv, float th) {
        return mat2(cos(th), sin(th), -sin(th), cos(th)) * uv;
      }
      float neuro_shape(vec2 uv, float t, float p) {
        vec2 sine_acc = vec2(0.0);
        vec2 res = vec2(0.0);
        float scale = 8.0;
        for (int j = 0; j < 15; j++) {
          uv = rotate(uv, 1.0);
          sine_acc = rotate(sine_acc, 1.0);
          vec2 layer = uv * scale + float(j) + sine_acc - t;
          sine_acc += sin(layer) + 2.4 * p;
          res += (0.5 + 0.5 * cos(layer)) / scale;
          scale *= 1.2;
        }
        return res.x + res.y;
      }
      void main() {
        vec2 uv = 0.5 * vUv;
        uv.x *= u_ratio;
        vec2 pointer = vUv - u_pointer_position;
        pointer.x *= u_ratio;
        float p = clamp(length(pointer), 0.0, 1.0);
        p = 0.5 * pow(1.0 - p, 2.0);
        float t = u_speed * u_time;
        vec3 col = vec3(0.0);
        float noise = neuro_shape(uv, t, p);
        noise = 1.2 * pow(noise, 3.0);
        noise += pow(noise, 10.0);
        noise = max(0.0, noise - 0.5);
        noise *= (1.0 - length(vUv - 0.5));
        col = u_color * noise;
        gl_FragColor = vec4(col, noise);
      }
    `;
    const canvasEl = canvasRef.current;
    if (!canvasEl) return null;
    // `low-power` prefers the integrated GPU on dual-GPU machines and
    // `antialias: false` skips MSAA — a fullscreen quad has no edges.
    const ctx =
      canvasEl.getContext('webgl', {
        powerPreference: 'low-power',
        antialias: false,
      }) ||
      canvasEl.getContext('webgl') ||
      canvasEl.getContext('experimental-webgl');
    if (!ctx) {
      console.error('WebGL not supported');
      return null;
    }
    glRef.current = ctx;
    const vertexShader = createShader(ctx, vsSource, ctx.VERTEX_SHADER);
    const fragmentShader = createShader(ctx, fsSource, ctx.FRAGMENT_SHADER);
    const shaderProgram = createProgram(ctx, vertexShader!, fragmentShader!);
    if (!shaderProgram) return null;
    uniformsRef.current = getUniforms(ctx, shaderProgram);
    const vertices = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    const vertexBuffer = ctx.createBuffer();
    ctx.bindBuffer(ctx.ARRAY_BUFFER, vertexBuffer);
    ctx.bufferData(ctx.ARRAY_BUFFER, vertices, ctx.STATIC_DRAW);
    ctx.useProgram(shaderProgram);
    const positionLocation = ctx.getAttribLocation(shaderProgram, 'a_position');
    ctx.enableVertexAttribArray(positionLocation);
    ctx.vertexAttribPointer(positionLocation, 2, ctx.FLOAT, false, 0, 0);
    return ctx;
  };

  const createShader = (gl: WebGLRenderingContext, source: string, type: number) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const createProgram = (gl: WebGLRenderingContext, vs: WebGLShader, fs: WebGLShader) => {
    const program = gl.createProgram();
    if (!program) return null;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(program));
      return null;
    }
    return program;
  };

  const getUniforms = (gl: WebGLRenderingContext, program: WebGLProgram) => {
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < uniformCount; i++) {
      const uniformName = gl.getActiveUniform(program, i)!.name;
      uniforms[uniformName] = gl.getUniformLocation(program, uniformName);
    }
    return uniforms;
  };

  /** Draw one frame with the current uniforms. */
  const drawFrame = () => {
    const gl = glRef.current;
    if (!gl) return;
    gl.uniform1f(uniformsRef.current.u_time!, performance.now());
    gl.uniform2f(
      uniformsRef.current.u_pointer_position!,
      pointer.current.x / window.innerWidth,
      1 - pointer.current.y / window.innerHeight,
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  /** Desktop loop — throttled to ~30fps. */
  const render = () => {
    const gl = glRef.current;
    if (!gl) return;
    rafRef.current = requestAnimationFrame(render);
    const now = performance.now();
    if (now - lastDrawRef.current < FRAME_BUDGET_MS) return;
    lastDrawRef.current = now;
    // 0.36 at 30fps ≈ the same follow time-constant as 0.2 at 60fps.
    pointer.current.x += (pointer.current.tX - pointer.current.x) * 0.36;
    pointer.current.y += (pointer.current.tY - pointer.current.y) * 0.36;
    drawFrame();
  };

  const resizeCanvas = () => {
    const canvasEl = canvasRef.current;
    const gl = glRef.current;
    if (!canvasEl || !gl) return;
    // Cap the backing-buffer resolution: phones render at 1× CSS pixels,
    // desktops at ≤1.5× — the smooth noise upscale is indistinguishable.
    const maxDpr = isCoarsePointer() ? 1 : 1.5;
    const devicePixelRatio = Math.min(window.devicePixelRatio || 1, maxDpr);
    canvasEl.width = Math.max(1, Math.round(window.innerWidth * devicePixelRatio));
    canvasEl.height = Math.max(1, Math.round(window.innerHeight * devicePixelRatio));
    if (uniformsRef.current.u_ratio) {
      gl.uniform1f(uniformsRef.current.u_ratio!, canvasEl.width / canvasEl.height);
    }
    gl.viewport(0, 0, canvasEl.width, canvasEl.height);
  };

  const setupEvents = () => {
    const updateMousePosition = (x: number, y: number) => {
      pointer.current.tX = x;
      pointer.current.tY = y;
    };
    const pointermove = (e: PointerEvent) => updateMousePosition(e.clientX, e.clientY);
    const touchmove = (e: TouchEvent) => {
      if (e.targetTouches[0]) updateMousePosition(e.targetTouches[0].clientX, e.targetTouches[0].clientY);
    };
    const click = (e: MouseEvent) => updateMousePosition(e.clientX, e.clientY);
    window.addEventListener('pointermove', pointermove, { passive: true });
    window.addEventListener('touchmove', touchmove, { passive: true });
    window.addEventListener('click', click);
    return () => {
      window.removeEventListener('pointermove', pointermove);
      window.removeEventListener('touchmove', touchmove);
      window.removeEventListener('click', click);
    };
  };

  useEffect(() => {
    const gl = initShader();
    if (!gl) return;
    const coarse = isCoarsePointer();
    resizeCanvas();
    gl.uniform3f(uniformsRef.current.u_color!, colorRef.current[0], colorRef.current[1], colorRef.current[2]);
    gl.uniform1f(uniformsRef.current.u_speed!, speed);

    let cleanupEvents: (() => void) | null = null;
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    const resizeListener = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resizeCanvas();
        // Redraw the static frame at the new size on touch devices.
        if (coarse) drawFrame();
      }, 150);
    };
    window.addEventListener('resize', resizeListener);

    if (coarse) {
      // ── MOBILE LITE: one static frame, centred pointer falloff so the
      // pattern stays symmetric. No rAF loop, no pointer listeners —
      // zero continuous GPU/CPU cost for the whole session.
      pointer.current.x = window.innerWidth / 2;
      pointer.current.y = window.innerHeight / 2;
      drawFrame();
    } else {
      cleanupEvents = setupEvents();
      render();
    }

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', resizeListener);
      cleanupEvents?.();
    };
    // Stable deps: `speed` is a number prop and colour flows through
    // colorRef + the uniform-update effect below.
  }, [speed]);

  // Colour tint changes update the uniform in place — no shader
  // recompilation, no loop restart.
  const colorKey = color.join(',');
  useEffect(() => {
    const gl = glRef.current;
    const loc = uniformsRef.current.u_color;
    if (!gl || !loc) return;
    const [r, g, b] = colorKey.split(',').map(Number);
    gl.uniform3f(loc, r, g, b);
  }, [colorKey]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        opacity,
        zIndex: 0,
      }}
    />
  );
}
