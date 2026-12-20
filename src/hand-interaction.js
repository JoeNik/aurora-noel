const clamp01 = value => Math.min(1, Math.max(0, value))
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const stickyTargetMs = 250
const pinchCooldownMs = 400
const hitPadding = 18
const hitSnapRadius = 112
const rotationDeadZone = 0.012
const maxRotationStep = 0.12
const rotationGain = 2.4
const scrollDeadZone = .11
const scrollCooldownMs = 360

function validPoint(value) {
  return Number.isFinite(value) ? clamp01(value) : .5
}

function hitScore(point, target, viewport = {}) {
  const width = Math.max(1, Number(viewport?.width) || 1280)
  const height = Math.max(1, Number(viewport?.height) || 720)
  const dx = (point.x - target.x) * width
  const dy = (point.y - target.y) * height
  const halfWidth = Math.max(0, Number(target.width) || 0) * width / 2
  const halfHeight = Math.max(0, Number(target.height) || 0) * height / 2
  const outsideX = Math.max(0, Math.abs(dx) - halfWidth - hitPadding)
  const outsideY = Math.max(0, Math.abs(dy) - halfHeight - hitPadding)
  if (Math.hypot(outsideX, outsideY) > hitSnapRadius) return Infinity
  return Math.hypot(dx, dy)
}

function nearestTarget(point, targets, viewport) {
  let nearest = null
  let nearestScore = Infinity
  for (const target of targets) {
    if (!target || target.id == null) continue
    if (![target.x, target.y, target.width, target.height].every(Number.isFinite)) continue
    const score = hitScore(point, target, viewport)
    if (score < nearestScore) {
      nearest = target
      nearestScore = score
    }
  }
  return nearest
}

export function createHandInteraction() {
  let targetId = null
  let targetSince = -Infinity
  let pinchDown = false
  let lastReleaseAt = -Infinity
  let pinchTargetId = null
  let rotationAnchor = null
  let scrollAnchor = null
  let palmMode = null
  let lastScrollAt = -Infinity
  let wasOpen = false
  let lastCursor = { x: .5, y: .5 }
  let zoomPhotoId=null,zoomId=null,zoomAnchorGap=null,zoomAnchorFactor=1,zoomFactor=1

  function update(hand, nowMs, targets = [], viewport = { width: 1280, height: 720 }) {
    const now = Number.isFinite(nowMs) ? nowMs : 0
    const list = Array.isArray(targets) ? targets : []
    const tracked = Boolean(hand && hand.tracked !== false && hand.present !== false)
    const gesture = hand?.gesture || 'idle'
    const pointer = { x: validPoint(hand?.x), y: validPoint(hand?.y) }
    const openedId=hand?.openedId??null,pinchGap=Number.isFinite(hand?.pinchGap)?hand.pinchGap:null
    if(openedId!==zoomPhotoId){zoomPhotoId=openedId;zoomFactor=1;zoomId=null;zoomAnchorGap=null}
    const activeZoom=Boolean(openedId&&tracked&&gesture==='pinch'&&pinchGap!==null&&pinchGap>0)
    if(!activeZoom){zoomId=null;zoomAnchorGap=null}
    else if(zoomId!==openedId||zoomAnchorGap===null){zoomId=openedId;zoomAnchorGap=pinchGap;zoomAnchorFactor=zoomFactor}
    else zoomFactor=clamp(zoomAnchorFactor*pinchGap/zoomAnchorGap,1,3.5)
    const palm = { x: validPoint(hand?.palmX ?? hand?.x), y: validPoint(hand?.palmY ?? hand?.y) }
    let rotation = 0
    let rotating = false

    if (!tracked) {
      targetId = null
      if (pinchDown && gesture !== 'pinch') lastReleaseAt = now
      pinchDown = gesture === 'pinch'
      pinchTargetId = null
      rotationAnchor = null
      scrollAnchor = null
      palmMode = null
      wasOpen = false
      rotating = false
      zoomId=null;zoomAnchorGap=null
      return { targetId, clickId: null, rotation, scroll: 0, scrolling: false, rotating, zoomId:null,zoomFactor,mode: gesture === 'fist' ? 'fist' : 'idle', x: lastCursor.x, y: lastCursor.y }
    }

    if (gesture === 'fist') {
      targetId = null
      if (pinchDown) lastReleaseAt = now
      pinchDown = false
      pinchTargetId = null
      rotationAnchor = null
      scrollAnchor = null
      palmMode = null
      wasOpen = false
      rotating = false
      zoomId=null;zoomAnchorGap=null
      lastCursor = pointer
      return { targetId, clickId: null, rotation, scroll: 0, scrolling: false, rotating, zoomId:null,zoomFactor,mode: 'fist', x: pointer.x, y: pointer.y }
    }

    if (gesture === 'open') {
      const selected = nearestTarget(pointer, list, viewport)
      targetId = selected?.id ?? null
      pinchTargetId = null
      if (pinchDown) lastReleaseAt = now
      pinchDown = false
      let scroll = 0
      if (!wasOpen || scrollAnchor === null) {
        rotationAnchor = palm.x
        scrollAnchor = palm.y
        palmMode = null
        lastScrollAt = -Infinity
        wasOpen = true
      } else {
        const verticalDelta = palm.y - scrollAnchor
        const horizontalDelta = palm.x - rotationAnchor
        if (palmMode === null) {
          if (Math.abs(verticalDelta) >= scrollDeadZone && Math.abs(verticalDelta) > Math.abs(horizontalDelta) * 1.25) palmMode = 'scroll'
          else if (Math.abs(horizontalDelta) > rotationDeadZone && Math.abs(horizontalDelta) > Math.abs(verticalDelta) * 1.25) palmMode = 'rotate'
        }
        if (palmMode === 'scroll') {
          if (Math.abs(verticalDelta) >= scrollDeadZone && now - lastScrollAt >= scrollCooldownMs) {
            scroll = -Math.sign(verticalDelta)
            scrollAnchor = palm.y
            lastScrollAt = now
          }
        } else if (palmMode === 'rotate' && Math.abs(horizontalDelta) > rotationDeadZone) {
          rotation = clamp(horizontalDelta * rotationGain, -maxRotationStep, maxRotationStep)
          rotationAnchor = palm.x
        }
      }
      rotating = palmMode !== 'scroll'
      const x = selected ? validPoint(selected.x) : pointer.x
      const y = selected ? validPoint(selected.y) : pointer.y
      lastCursor = { x, y }
      return { targetId, clickId: null, rotation, scroll, scrolling: palmMode === 'scroll', rotating, zoomId:null,zoomFactor,mode: 'open', x, y }
    }

    rotationAnchor = null
    scrollAnchor = null
    palmMode = null
    wasOpen = false
    const isPinch = gesture === 'pinch'
    const wasPinching = pinchDown
    if (!isPinch && wasPinching) {
      lastReleaseAt = now
      pinchDown = false
      pinchTargetId = null
    }

    const locked = list.find(target => target?.id === targetId) || null
    const candidate = nearestTarget(pointer, list, viewport)
    let selected = null

    if (isPinch && wasPinching && pinchTargetId != null) {
      selected = list.find(target => target?.id === pinchTargetId) || null
      targetId = selected?.id ?? null
    } else if (isPinch && !wasPinching) {
      selected = locked || candidate
      targetId = selected?.id ?? null
      pinchTargetId = targetId
      if (targetId !== locked?.id) targetSince = now
    } else if (locked && candidate && now - targetSince < stickyTargetMs) {
      selected = locked
      targetId = locked.id
    } else {
      selected = candidate
      const nextId = selected?.id ?? null
      if (nextId !== targetId) targetSince = now
      targetId = nextId
    }

    const x = selected ? validPoint(selected.x) : pointer.x
    const y = selected ? validPoint(selected.y) : pointer.y
    const risingEdge = isPinch && !wasPinching
    const clickId = openedId?null:risingEdge && selected && now - lastReleaseAt >= pinchCooldownMs ? selected.id : null
    if (risingEdge) pinchTargetId = selected?.id ?? null
    pinchDown = isPinch
    lastCursor = { x, y }
    return { targetId, clickId, rotation, scroll: 0, scrolling: false, rotating,zoomId:activeZoom?zoomId:null,zoomFactor,mode: gesture, x, y }
  }

  return { update }
}
