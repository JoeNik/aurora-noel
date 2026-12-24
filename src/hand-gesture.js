export const idleHand = { x: .5, y: .5, palmX: .5, palmY: .5, present: false, tracked: false, lastSeen: null, gesture: 'idle', pinchGap: null }

const fingers = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]
const palmLandmarks = [0, 5, 9, 13, 17]
const trackingGraceMs = 700

// 进入某手势需要持续的时间；捏合 0ms 确认，但档位由下方清晰度门槛控制
const confirmation = { fist: 100, pinch: 0, open: 40, hover: 75 }
// 只在离开握拳时保留短暂容错，其余切换立即响应
const releaseDelay = { pinch: 0, fist: 50, open: 0, hover: 0 }

// 捏合双阈值：只有指尖真正对捏才进入，退出留少量迟滞避免抖动
const pinchEnter = .42
const pinchExit = .52
// 只有指尖贴得很紧才允许单帧触发；普通距离需要连续两帧确认
const pinchTight = .26
const pinchFramesNeeded = 2
// 手掌过远时关键点噪声很大，直接不判定捏合/握拳
const minPalm = .045

export function createHandTracker() {
  let current = idleHand
  let lastSeen = -Infinity
  let candidate = 'idle'
  let candidateSince = 0
  let candidateFrames = 0
  let separatedSince = null
  let missingFrames = 0
  let gap = null
  let palmSize = null
  let pinchFrames = 0

  return (marks, aspect, now, worldMarks) => {
    if (!marks) {
      candidate = current.gesture
      candidateSince = now
      candidateFrames = 0
      separatedSince = null
      gap = null
      palmSize = null
      pinchFrames = 0
      missingFrames++
      if (missingFrames >= 4 && now - lastSeen > trackingGraceMs) {
        current = { ...idleHand, lastSeen: Number.isFinite(lastSeen) ? lastSeen : null, pinchGap: null }
      } else {
        current = { ...current, tracked: false, pinchGap: null }
      }
      return current
    }
    lastSeen = now
    missingFrames = 0

    // World landmarks preserve finger separation when a palm turns toward its edge.
    const hasDepth = worldMarks?.length === 21
    const points = hasDepth ? worldMarks : marks
    const xScale = hasDepth ? 1 : aspect
    const vector = (a, b) => [
      (points[b].x - points[a].x) * xScale,
      points[b].y - points[a].y,
      hasDepth ? points[b].z - points[a].z : 0,
    ]
    const distance = (a, b) => Math.hypot(...vector(a, b))
    const palm = Math.max(.018, distance(0, 9), distance(5, 17) * .96)
    // 手掌尺寸与虎口间距做低通，单帧关键点跳动不会直接翻转手势
    palmSize = palmSize === null ? palm : palmSize + (palm - palmSize) * .5
    // 合拢与张开都快速跟随；退出捏合由更大阈值保证稳定，不能靠平滑拖住释放
    const rawGap = distance(4, 8) / Math.max(palmSize, .001)
    gap = gap === null ? rawGap : rawGap < gap ? gap + (rawGap - gap) * .8 : gap + (rawGap - gap) * .85

    const curled = fingers.map(([base, joint, tip]) => {
      const inward = vector(base, joint)
      const outward = vector(joint, tip)
      const alignment = inward.reduce((sum, component, i) => sum + component * outward[i], 0)
      return alignment < .42 * Math.hypot(...inward) * Math.hypot(...outward)
        && distance(tip, base) < palmSize * .58
        && distance(tip, 0) < distance(joint, 0) * 1.02
    })
    const fullyCurled = curled.every(Boolean)
    const fullyOpen = fingers.every(([, joint, tip]) => distance(tip, 0) > distance(joint, 0) * 1.17)
    const thumbToPalm = distance(4, 9)
    const thumbTucked = thumbToPalm < palmSize * .74 && thumbToPalm < distance(3, 9) + palmSize * .06
    const nearEnough = palmSize > minPalm
    const fist = nearEnough && fullyCurled && thumbTucked
    // Closing the palm, cupping it, or laying the thumb along the fingers brings the thumb
    // tip near the index tip. A deliberate pinch keeps the index reaching forward, the thumb
    // clear of the palm, and the middle/ring fingertips away from the pinch point.
    const indexTucked = curled[0]
    const indexReach = distance(8, 0) > palmSize * 1.12
    const thumbClear = thumbToPalm > palmSize * .55
    const otherFingersClear = distance(4, 12) > palmSize * .55 && distance(4, 16) > palmSize * .50
    const pinchShape = nearEnough && !fist && !indexTucked && indexReach && thumbClear && otherFingersClear
    if (pinchShape && gap < (current.gesture === 'pinch' ? pinchExit : pinchEnter)) pinchFrames++
    else pinchFrames = 0
    const pinch = pinchShape && pinchFrames > 0 && (current.gesture === 'pinch' || pinchFrames >= pinchFramesNeeded || gap < pinchTight)

    let next = 'hover'
    if (fist) next = 'fist'
    else if (pinch) next = 'pinch'
    else if (fullyOpen) next = 'open'

    if (next !== candidate) {
      candidate = next
      candidateSince = now
      candidateFrames = 0
    }
    candidateFrames++

    let gesture = current.present ? current.gesture : 'hover'
    const enoughFrames = next !== 'fist' || candidateFrames >= 3
    if (gesture === 'pinch' && next !== 'pinch') {
      // 超过退出阈值的一帧就释放捏合，下一次捏合才能产生新的上升沿
      separatedSince = null
      if (enoughFrames && (next !== 'fist' || now - candidateSince >= confirmation.fist)) gesture = next
    } else if (next !== gesture && releaseDelay[gesture] > 0) {
      // 松手/张开时先保持一会，同时新姿势本身也要满足确认时长，避免直接跳变
      separatedSince ??= now
      if (enoughFrames && now - separatedSince >= releaseDelay[gesture] && now - candidateSince >= confirmation[next]) gesture = next
    } else {
      separatedSince = null
      if (enoughFrames && now - candidateSince >= confirmation[next]) gesture = next
    }

    const x = Math.min(1, Math.max(0, 1 - marks[8].x))
    const y = Math.min(1, Math.max(0, marks[8].y))
    const palmX = Math.min(1, Math.max(0, 1 - palmLandmarks.reduce((sum, index) => sum + marks[index].x, 0) / palmLandmarks.length))
    const palmY = Math.min(1, Math.max(0, palmLandmarks.reduce((sum, index) => sum + marks[index].y, 0) / palmLandmarks.length))
    const smoothing = current.present && current.tracked && current.gesture !== 'fist' ? .38 : 1
    current = {
      x: current.x + (x - current.x) * smoothing,
      y: current.y + (y - current.y) * smoothing,
      palmX: current.palmX + (palmX - current.palmX) * smoothing,
      palmY: current.palmY + (palmY - current.palmY) * smoothing,
      present: true,
      tracked: true,
      lastSeen: now,
      gesture,
      pinchGap: gesture === 'pinch' && Number.isFinite(gap) ? gap : null,
    }
    return current
  }
}
