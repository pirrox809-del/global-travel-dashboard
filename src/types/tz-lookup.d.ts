declare module 'tz-lookup' {
  /** Returns the IANA timezone name for a given lat/lon. */
  function tzlookup(lat: number, lon: number): string;
  export default tzlookup;
}
