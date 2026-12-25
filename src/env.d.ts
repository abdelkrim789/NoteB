/// <reference types="vite/client" />
declare const __PREVIEW__: boolean
declare module 'virtual:props' { const base64: string; export default base64 }
declare module '@fontsource/*'
declare module '@fontsource-variable/*'
declare module 'virtual:cutout' { type F = { url?: string; b64?: string }; const f: { net: any; wasm: F; bin: F }; export default f }
