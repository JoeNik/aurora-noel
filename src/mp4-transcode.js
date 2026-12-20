const RECORDING_MIMES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
]
const INPUT_FILE = 'input.webm'
const OUTPUT_FILE = 'output.mp4'
const CONVERSION_ARGS = ['-i', INPUT_FILE, '-map', '0:v:0', '-map', '0:a?', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', OUTPUT_FILE]

function makeAbortError() {
  return new DOMException('MP4 conversion aborted', 'AbortError')
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw makeAbortError()
}

function waitWithAbort(value, signal) {
  const pending = Promise.resolve(value)
  if (!signal) return pending
  if (signal.aborted) {
    pending.catch(() => {})
    return Promise.reject(makeAbortError())
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener('abort', onAbort)
      reject(makeAbortError())
    }
    signal.addEventListener('abort', onAbort, { once: true })
    pending.then(
      result => { signal.removeEventListener('abort', onAbort); resolve(result) },
      error => { signal.removeEventListener('abort', onAbort); reject(error) },
    )
  })
}

function isMp4(data) {
  return data instanceof Uint8Array && data.byteLength >= 12 && String.fromCharCode(...data.subarray(4, 8)) === 'ftyp'
}

function isWebm(data) {
  return data.byteLength >= 4 && data[0] === 0x1a && data[1] === 0x45 && data[2] === 0xdf && data[3] === 0xa3
}

/** Returns a supported recording MIME, preferring native MP4; null means unsupported. */
export function chooseRecordingMime(Recorder = globalThis.MediaRecorder) {
  if (typeof Recorder?.isTypeSupported !== 'function') return null
  for (const mime of RECORDING_MIMES) {
    try { if (Recorder.isTypeSupported(mime)) return mime } catch {}
  }
  return null
}

/** Never label a WebM recording as MP4 just by changing its filename. */
export function extensionForMime(mime) {
  const type = typeof mime === 'string' ? mime.split(';', 1)[0].trim().toLowerCase() : ''
  if (type === 'video/mp4') return 'mp4'
  if (type === 'video/webm') return 'webm'
  return null
}

/**
 * Returns the original native MP4 Blob, or a locally encoded H264/yuv420p MP4.
 * onProgress receives monotonic fractions 0..1; 1 means validated and released.
 * Each WebM call owns its own worker. createRuntime is a test adapter returning
 * { ffmpeg, loadConfig: { coreURL, wasmURL, classWorkerURL } } (sync or async).
 */
export async function transcodeToMp4(blob, { signal, onProgress, createRuntime } = {}) {
  throwIfAborted(signal)
  if (!(blob instanceof Blob)) throw new TypeError('Expected a recorded video Blob')
  if (!blob.size) throw new Error('Cannot convert an empty recording')
  const extension = extensionForMime(blob.type)
  if (!extension) throw new Error('Unsupported recording container MIME')
  const input = new Uint8Array(await waitWithAbort(blob.arrayBuffer(), signal))
  throwIfAborted(signal)
  if (extension === 'mp4' ? !isMp4(input) : !isWebm(input)) throw new Error('Recorded container does not match its MIME')
  if (extension === 'mp4') return blob

  let ffmpeg = null
  let terminated = false
  let active = true
  let progress = -1
  let result
  const reportProgress = value => {
    if (!active || signal?.aborted || typeof value !== 'number' || !Number.isFinite(value)) return
    const next = Math.max(0, Math.min(1, value))
    if (next <= progress) return
    progress = next
    try { onProgress?.(next) } catch {}
  }
  const terminate = () => {
    if (!ffmpeg || terminated) return
    terminated = true
    try { ffmpeg.terminate() } catch {}
  }
  const onAbort = () => terminate()
  const onProgressEvent = data => reportProgress(Math.min(.99, typeof data?.progress === 'number' ? data.progress : NaN))
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    reportProgress(0)
    throwIfAborted(signal)
    const getRuntime = createRuntime ?? (async () => {
      const { createFfmpegRuntime } = await import('./ffmpeg-runtime.js')
      return createFfmpegRuntime()
    })
    const runtimePromise = Promise.resolve().then(() => {
      throwIfAborted(signal)
      return getRuntime()
    }).then(runtime => {
      ffmpeg = runtime?.ffmpeg
      // Module imports are not abortable: release a runtime that arrives late.
      if (signal?.aborted) terminate()
      return runtime
    })
    const runtime = await waitWithAbort(runtimePromise, signal)
    if (!ffmpeg || !runtime.loadConfig) throw new Error('本机 FFmpeg WASM runtime 不可用')
    throwIfAborted(signal)
    ffmpeg.on('progress', onProgressEvent)
    await waitWithAbort(ffmpeg.load(runtime.loadConfig), signal)
    throwIfAborted(signal)
    await waitWithAbort(ffmpeg.writeFile(INPUT_FILE, input), signal)
    throwIfAborted(signal)
    const exitCode = await waitWithAbort(ffmpeg.exec([...CONVERSION_ARGS], -1), signal)
    throwIfAborted(signal)
    if (exitCode !== 0) throw new Error(`FFmpeg conversion failed (${exitCode})`)
    const bytes = await waitWithAbort(ffmpeg.readFile(OUTPUT_FILE), signal)
    throwIfAborted(signal)
    if (!isMp4(bytes)) throw new Error('FFmpeg did not produce a valid MP4 file')
    result = new Blob([bytes], { type: 'video/mp4' })
  } catch (error) {
    throw signal?.aborted ? makeAbortError() : error
  } finally {
    active = false
    if (ffmpeg) {
      try { ffmpeg.off('progress', onProgressEvent) } catch {}
      // A synchronous WASM exec cannot process unlink messages while running.
      // Abort terminates first (discarding the entire MEMFS); these best-effort
      // unlinks reject promptly on that terminated instance, never delay cancel.
      for (const path of [INPUT_FILE, OUTPUT_FILE]) {
        try { await waitWithAbort(ffmpeg.deleteFile(path), signal) } catch {}
      }
      terminate()
    }
    signal?.removeEventListener('abort', onAbort)
  }

  throwIfAborted(signal)
  active = true
  reportProgress(1)
  active = false
  return result
}
