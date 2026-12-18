export function createExportSession({ onError = () => {}, clearTimer = clearTimeout } = {}) {
  const timers = new Map()
  const timerHistory = new Map()
  const tracks = new Set()
  const releases = []
  const registeredReleases = new Set()
  const releasedReleases = new Set()
  const stoppedTracks = new WeakSet()
  const audioCaptures = new WeakSet()
  const releasedTimerIds = new Map()
  let cancelled = false
  let failed = false
  let finished = false

  function report(error) {
    failed = true
    try { onError(error) } catch {}
  }

  function release(action) {
    try { action() }
    catch (error) { report(error) }
  }

  function stopTrack(track) {
    if (!track || (typeof track !== 'object' && typeof track !== 'function')) return
    if (stoppedTracks.has(track)) return
    stoppedTracks.add(track)
    if (track.readyState === 'ended') return
    track.stop()
  }

  function stopStream(stream) {
    if (!stream || typeof stream.getTracks !== 'function') return
    let streamTracks
    try { streamTracks = stream.getTracks() }
    catch (error) { report(error); return }
    for (const track of streamTracks) release(() => stopTrack(track))
  }

  function trackRelease(action) {
    if (typeof action !== 'function' || registeredReleases.has(action)) return
    registeredReleases.add(action)
    if (finished) {
      releasedReleases.add(action)
      release(action)
    } else releases.push(action)
  }

  function trackStream(stream) {
    if (!stream || typeof stream.getTracks !== 'function') return
    if (finished) {
      stopStream(stream)
      return
    }
    let streamTracks
    try { streamTracks = stream.getTracks() }
    catch (error) { report(error); return }
    for (const track of streamTracks) tracks.add(track)
  }

  function trackTimer(id, clear = clearTimer) {
    if (id == null || typeof clear !== 'function') return
    if (finished) {
      let released = releasedTimerIds.get(clear)
      if (!released) releasedTimerIds.set(clear, released = new Set())
      if (released.has(id)) return
      released.add(id)
      release(() => clear(id))
      return
    }
    let history = timerHistory.get(clear)
    if (!history) timerHistory.set(clear, history = new Set())
    if (history.has(id)) return
    history.add(id)
    let pending = timers.get(clear)
    if (!pending) timers.set(clear, pending = new Set())
    pending.add(id)
  }

  function untrackTimer(id, clear = clearTimer) {
    timers.get(clear)?.delete(id)
    timerHistory.get(clear)?.delete(id)
  }

  function trackAudioCapture(capture) {
    if (!capture || (typeof capture !== 'object' && typeof capture !== 'function')) return
    if (audioCaptures.has(capture)) return
    audioCaptures.add(capture)
    const releaseCapture = () => {
      let disconnectError, tracksError
      try { capture.disconnect?.() }
      catch (error) { disconnectError = error }
      try { stopStream(capture.stream) }
      catch (error) { tracksError = error }
      if (disconnectError) throw disconnectError
      if (tracksError) throw tracksError
    }
    trackRelease(releaseCapture)
  }

  function finish() {
    if (finished) return false
    finished = true
    for (const [clear, ids] of timers) {
      let released = releasedTimerIds.get(clear)
      if (!released) releasedTimerIds.set(clear, released = new Set())
      for (const id of ids) {
        released.add(id)
        release(() => clear(id))
      }
    }
    timers.clear()
    for (const track of tracks) release(() => stopTrack(track))
    tracks.clear()
    for (const action of releases.reverse()) {
      if (releasedReleases.has(action)) continue
      releasedReleases.add(action)
      release(action)
    }
    releases.length = 0
    return !cancelled && !failed
  }

  return {
    trackRelease,
    trackStream,
    trackTimer,
    untrackTimer,
    trackAudioCapture,
    cancel() { cancelled = true },
    fail() { failed = true },
    finish,
    get cancelled() { return cancelled },
    get failed() { return failed },
    get finished() { return finished },
  }
}

export function createRenderCapture({ width, height, camera, controls, renderer, composer, bloom, sky, fitCamera }) {
  return (captureWidth, captureHeight) => {
    const previous = {
      width, height, aspect: camera.aspect,
      view: camera.view ? { ...camera.view } : null,
      position: camera.position?.clone?.(),
      quaternion: camera.quaternion?.clone?.(),
      zoom: camera.zoom,
      controlsTarget: controls?.target?.clone?.(),
      controlsAutoRotate: controls?.autoRotate,
      controlsAutoRotateSpeed: controls?.autoRotateSpeed,
      pixelRatio: renderer.getPixelRatio(),
      composerPixelRatio: composer?._pixelRatio ?? renderer.getPixelRatio(),
      composerWidth: composer?._width ?? width,
      composerHeight: composer?._height ?? height,
      bloomStrength: bloom?.strength, bloomRadius: bloom?.radius,
      composerRenderToScreen: composer?.renderToScreen,
    }
    let restored = false
    const fit = () => fitCamera()
    const restore = () => {
      if (restored) return
      restored = true
      let restoreError
      const attempt = action => {
        try { action() } catch (error) { restoreError ??= error }
      }
      const actions = [
        () => renderer.setPixelRatio(previous.pixelRatio),
        () => composer?.setPixelRatio(previous.composerPixelRatio),
        () => renderer.setSize(previous.width, previous.height, false),
        () => composer?.setSize(previous.composerWidth, previous.composerHeight),
        () => sky.resize(previous.width, previous.height),
        () => { camera.aspect = previous.aspect },
        () => {
          if (previous.view) {
            camera.setViewOffset(previous.view.fullWidth, previous.view.fullHeight, previous.view.offsetX, previous.view.offsetY, previous.view.width, previous.view.height)
            camera.view = { ...previous.view }
          } else {
            camera.clearViewOffset()
            camera.view = null
          }
        },
        () => { if (controls?.target && previous.controlsTarget) controls.target.copy(previous.controlsTarget) },
        () => {
          if (controls) {
            // Flush export-time OrbitControls damping without advancing the saved view.
            const damping = controls.enableDamping
            controls.autoRotate = false;controls.enableDamping = false
            try { controls.update() }
            finally { controls.enableDamping = damping }
          }
        },
        () => { if (camera.position && previous.position) camera.position.copy(previous.position) },
        () => { if (camera.quaternion && previous.quaternion) camera.quaternion.copy(previous.quaternion) },
        () => { if (controls && previous.controlsAutoRotate !== undefined) controls.autoRotate = previous.controlsAutoRotate },
        () => { if (controls && previous.controlsAutoRotateSpeed !== undefined) controls.autoRotateSpeed = previous.controlsAutoRotateSpeed },
        fit,
        () => camera.updateProjectionMatrix?.(),
        () => { if (bloom && previous.bloomStrength !== undefined) bloom.strength = previous.bloomStrength },
        () => { if (bloom && previous.bloomRadius !== undefined) bloom.radius = previous.bloomRadius },
        () => { if (composer && previous.composerRenderToScreen !== undefined) composer.renderToScreen = previous.composerRenderToScreen },
      ]
      for (const action of actions) attempt(action)
      if (restoreError) throw restoreError
    }
    try {
      renderer.setPixelRatio(1)
      composer?.setPixelRatio(1)
      renderer.setSize(captureWidth, captureHeight, false)
      composer?.setSize(captureWidth, captureHeight)
      sky.resize(captureWidth, captureHeight)
      camera.aspect = captureWidth / captureHeight
      camera.clearViewOffset()
      fit()
      if (bloom) bloom.radius = .36
      return restore
    } catch (error) {
      try { restore() } catch {}
      throw error
    }
  }
}

export function waitForFrames(session, requestFrame, cancelFrame, count = 2) {
  return new Promise(resolve => {
    let remaining = Math.max(1, Math.floor(Number(count) || 1))
    let settled = false
    let currentId = null
    const done = () => {
      if (settled) return
      settled = true
      if (currentId != null) {
        session.untrackTimer?.(currentId, cancelFrame)
        currentId = null
      }
      resolve()
    }
    session.trackRelease(done)
    const advance = () => {
      if (session.cancelled || session.finished) {
        done()
        return
      }
      session.untrackTimer?.(currentId, cancelFrame)
      currentId = null
      remaining -= 1
      if (remaining <= 0) {
        done()
        return
      }
      currentId = requestFrame(advance)
      session.trackTimer(currentId, cancelFrame)
    }
    if (session.cancelled || session.finished) done()
    else {
      currentId = requestFrame(advance)
      session.trackTimer(currentId, cancelFrame)
    }
  })
}
