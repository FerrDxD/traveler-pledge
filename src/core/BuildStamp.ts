/**
 * Build stamp written into save metadata so a save records the exact build
 * that produced it. Vite injects the value from `package.json`; the fallback
 * keeps the constant defined for tests and non-bundled runs.
 */
export const BUILD_STAMP: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0';