// whatwg-fetch ships no types; it is React Native's fetch polyfill, used in
// one test to run pinnedFetch on the classes the phone has.
declare module 'whatwg-fetch' {
  export const Request: typeof globalThis.Request;
  export const Response: typeof globalThis.Response;
  export const Headers: typeof globalThis.Headers;
}
