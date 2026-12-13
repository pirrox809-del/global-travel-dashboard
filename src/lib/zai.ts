/**
 * zai.ts — the single place where the app resolves its LLM connection.
 *
 * The app talks to OpenRouter (https://openrouter.ai), an OpenAI-compatible
 * gateway with many free models (`:free` suffix) — no credit card needed:
 *
 *      ZAI_BASE_URL  OpenAI-compatible base URL (default: https://openrouter.ai/api/v1)
 *      ZAI_API_KEY   required — OpenRouter API key, sent as the Bearer key
 *      ZAI_MODEL     optional — model for briefs/translations
 *                    (default: openrouter/free — routed to a free model)
 *      ZAI_CHAT_MODEL optional — model for the Travel AI chatbot
 *                    (default: openai/gpt-oss-120b:free)
 *
 * The variable names keep the historical `ZAI_` prefix so existing
 * deployments and docs keep working; the value is what changed.
 *
 * This module exposes a deliberately tiny OpenAI-style surface
 * (`chat.completions.create`) implemented with plain `fetch` — no SDK is
 * involved, so OpenRouter never receives unknown parameters it would
 * reject. Returns null when no key is configured — callers decide how to
 * degrade (the chat answers "not configured", content stays in English,
 * brief generation is skipped).
 */

export interface ZaiClient {
  chat: {
    completions: {
      create: (args: ChatCompletionArgs) => Promise<ChatCompletionResult>;
    };
  };
}

export interface ZaiEnvConfig {
  baseUrl: string;
  apiKey: string;
  model?: string;
  chatModel?: string;
  token?: string;
  chatId?: string;
  userId?: string;
}

interface ChatCompletionArgs {
  model?: string;
  messages: { role: string; content: string }[];
  temperature?: number;
  max_tokens?: number;
  // Gateway-only extras (ignored by the OpenAI-compatible client).
  thinking?: unknown;
  [key: string]: unknown;
}

interface ChatCompletionResult {
  choices: { message: { content?: string | null } }[];
}

let cached: ZaiClient | null = null;

const DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_MODEL = 'openrouter/free';
const DEFAULT_CHAT_MODEL = 'openai/gpt-oss-120b:free';

/** Read ZAI_* environment variables into a config, or null when no key is set. */
function envConfig(): ZaiEnvConfig | null {
  const apiKey = process.env.ZAI_API_KEY?.trim().replace(/^"|"$/g, '');
  if (!apiKey) return null;

  const baseUrl = process.env.ZAI_BASE_URL?.trim() || DEFAULT_BASE_URL;
  const config: ZaiEnvConfig = { baseUrl, apiKey };
  const model = process.env.ZAI_MODEL?.trim();
  if (model) config.model = model;
  const chatModel = process.env.ZAI_CHAT_MODEL?.trim();
  if (chatModel) config.chatModel = chatModel;
  const token = process.env.ZAI_TOKEN?.trim();
  const chatId = process.env.ZAI_CHAT_ID?.trim();
  const userId = process.env.ZAI_USER_ID?.trim();
  if (token) config.token = token;
  if (chatId) config.chatId = chatId;
  if (userId) config.userId = userId;
  return config;
}

/**
 * Minimal OpenAI-compatible chat client (fetch-based).
 * Sends ONLY standard parameters — no gateway-specific extras — so strict
 * providers like Groq accept the request. Exposes the same
 * `chat.completions.create()` surface the rest of the app already uses.
 *
 * Model auto-discovery: providers rotate model names over time (Groq
 * deprecated llama-3.3-70b-versatile, for example). When the configured
 * model is rejected with a model_not_found error — or ZAI_MODEL is unset —
 * the client queries the provider's GET /models endpoint and picks a
 * usable chat model from its preference list, then caches the choice for
 * the lifetime of the process.
 */
const MODEL_PREFERENCE = [
  'openrouter/free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'meta-llama/llama-4-scout-17b-16e-instruct:free',
  'openai/gpt-oss-120b:free',
  'deepseek/deepseek-chat-v3.1:free',
];

/** Endpoints/safety models that must never be picked as a chat fallback. */
const MODEL_EXCLUDE = /embed|whisper|tts|guard|playai|prompt-guard|safety|rerank|compound/i;

export function createOpenAiCompatClient(config: ZaiEnvConfig): ZaiClient {
  // OpenRouter is fail-over friendly: it routes a model id like
  // `openrouter/free` internally. The request retry logic below already
  // handles model fallbacks if OpenRouter rejects a specific model.
  const url = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const modelsUrl = `${config.baseUrl.replace(/\/+$/, '')}/models`;

  // Working models are cached PER HINT so different callers (chatbot vs
  // brief generator) keep separate lanes — and separate provider rate
  // limits, which most providers enforce per model.
  const resolvedByHint = new Map<string, string>();
  const deadModels = new Set<string>();
  let providerModelIds: string[] | null = null;

  async function listProviderModels(): Promise<string[]> {
    if (providerModelIds) return providerModelIds;
    providerModelIds = [];
    try {
      const res = await fetch(modelsUrl, {
        headers: { Authorization: `Bearer ${config.apiKey}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { data?: { id?: string }[] };
        providerModelIds = (data?.data ?? [])
          .map((m) => m.id)
          .filter((id): id is string => typeof id === 'string' && id.length > 0);
      }
    } catch {
      // Provider without a /models endpoint — fall through.
    }
    return providerModelIds;
  }

  /** Next model name to try for this hint, skipping anything attempted. */
  async function nextModel(tried: Set<string>, hint?: string): Promise<string | null> {
    const hintKey = hint ?? '__default__';
    const cached = resolvedByHint.get(hintKey);
    if (cached && !tried.has(cached)) return cached;
    if (hint && !tried.has(hint)) return hint;
    const configured = config.model;
    if (configured && !tried.has(configured)) return configured;

    const ids = await listProviderModels();
    for (const pref of MODEL_PREFERENCE) {
      if (ids.includes(pref) && !tried.has(pref) && !deadModels.has(pref)) return pref;
    }
    const fallback = ids.find((id) => !MODEL_EXCLUDE.test(id) && !tried.has(id) && !deadModels.has(id));
    return fallback ?? null;
  }

  async function create(args: ChatCompletionArgs): Promise<ChatCompletionResult> {
    // Whitelist standard OpenAI parameters; drop gateway-only extras.
    const baseBody: Record<string, unknown> = {
      messages: args.messages,
    };
    if (typeof args.temperature === 'number') baseBody.temperature = args.temperature;
    // Reasoning models (e.g. gpt-oss-*) spend part of the token budget
    // "thinking"; without an explicit budget the visible answer can come
    // back truncated. 8192 leaves room for both.
    if (typeof args.max_tokens === 'number') baseBody.max_tokens = args.max_tokens;
    else baseBody.max_tokens = 8192;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    };
    // OpenRouter attribution headers (optional but recommended: they show
    // the app name in the OpenRouter dashboard and lift rate limits).
    headers['HTTP-Referer'] = 'https://localhost:3000';
    headers['X-Title'] = 'Global Travel Dashboard';
    if (config.token) headers['X-Token'] = config.token;
    if (config.chatId) headers['X-Chat-Id'] = config.chatId;
    if (config.userId) headers['X-User-Id'] = config.userId;

    const tried = new Set<string>();
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < 4; attempt++) {
      const model = await nextModel(tried, args.model);
      if (!model) break;
      tried.add(model);

      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...baseBody, model }),
      });

      if (res.ok) {
        const data = (await res.json()) as ChatCompletionResult;
        // Providers occasionally return 200 with no choices (rate-limit
        // hiccup, empty generation). Treat that as a retryable failure —
        // throwing here lets the chat route's backoff logic try again.
        if (!data?.choices?.length) {
          throw new Error('LLM provider responded with an empty completion (no choices)');
        }
        // Cache the working model for this lane's subsequent requests.
        resolvedByHint.set(args.model ?? '__default__', model);
        return data;
      }

      const errBody = (await res.text().catch(() => '')).slice(0, 500);
      lastError = new Error(`LLM provider responded ${res.status}: ${errBody}`);

      // A model the provider has never heard of (or has decommissioned)
      // stays dead for the lifetime of this instance — never waste a
      // request on it again.
      if (res.status === 404 && /does not exist|model_not_found|model terminated/i.test(errBody)) {
        deadModels.add(model);
      }

      // Retry with another model only on "unknown model" style errors.
      const modelProblem = res.status === 404 || (res.status === 400 && /model/i.test(errBody));
      if (!modelProblem) throw lastError;
    }

    throw (
      lastError ??
      new Error('No usable chat model found on the configured LLM provider')
    );
  }

  return {
    chat: { completions: { create } },
  };
}

/**
 * Get the shared LLM client, or null when no credentials exist.
 * Successful instances are cached for the lifetime of the process.
 */
export async function getZai(): Promise<ZaiClient | null> {
  if (cached) return cached;

  const fromEnv = envConfig();
  if (fromEnv) {
    cached = createOpenAiCompatClient(fromEnv);
    return cached;
  }

  console.error(
    '[lib/zai] no LLM credentials: put your OpenRouter key in ZAI_API_KEY (see .env.example) — ' +
      'chat, translations and brief generation will stay disabled until then.',
  );
  return null;
}

/**
 * Model forwarded in each completion request (ZAI_MODEL).
 * Defaults to `openrouter/free`, which OpenRouter routes to a currently
 * available free model — so briefs and translations work with zero config
 * once a key is present. Change it in .env to pin a specific model, e.g.
 * `meta-llama/llama-3.3-70b-instruct:free` or `deepseek/deepseek-chat-v3.1:free`.
 */
export function zaiModel(): string | undefined {
  return process.env.ZAI_MODEL?.trim() || DEFAULT_MODEL;
}

/**
 * Preferred model for the site chatbot (ZAI_CHAT_MODEL).
 * Defaults to a fast free model so the chat stays snappy AND rides its own
 * rate-limit lane, separate from the heavy brief-generation calls
 * (OpenRouter enforces limits per model). If the provider rejects it, the
 * client's auto-discovery takes over seamlessly.
 */
export function zaiChatModel(): string | undefined {
  return process.env.ZAI_CHAT_MODEL?.trim() || DEFAULT_CHAT_MODEL;
}
