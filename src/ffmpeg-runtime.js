export function resolveFfmpegAssetUrls({ baseUrl, locationHref, coreURL, wasmURL, workerURL }) {
  const location = new URL(locationHref)
  const base = new URL(baseUrl, location)
  const sameOriginAsset = value => {
    if (typeof value !== 'string' || !value.trim()) throw new Error('FFmpeg requires a same-origin asset URL')
    const url = new URL(value, base)
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== location.origin) {
      throw new Error('FFmpeg requires same-origin HTTP(S) assets')
    }
    return url.href
  }
  return { coreURL: sameOriginAsset(coreURL), wasmURL: sameOriginAsset(wasmURL), classWorkerURL: sameOriginAsset(workerURL) }
}

// Keep the large single-thread core out of the initial app bundle. The worker
// query bundles its relative imports; plain ?url would copy a broken worker.
export async function createFfmpegRuntime() {
  if (typeof globalThis.Worker !== 'function' || typeof globalThis.WebAssembly !== 'object' || !globalThis.location?.href) {
    throw new Error('当前浏览器缺少 Worker / WebAssembly，无法进行本机 MP4 转换')
  }
  const [{ FFmpeg }, core, wasm, worker] = await Promise.all([
    import('@ffmpeg/ffmpeg'),
    import('@ffmpeg/core?url&no-inline'),
    import('@ffmpeg/core/wasm?url&no-inline'),
    import('@ffmpeg/ffmpeg/worker?worker&url&no-inline'),
  ])
  const loadConfig = resolveFfmpegAssetUrls({
    baseUrl: import.meta.env?.BASE_URL || '/',
    locationHref: globalThis.location.href,
    coreURL: core.default, wasmURL: wasm.default, workerURL: worker.default,
  })
  return { ffmpeg: new FFmpeg(), loadConfig }
}
