export const photoShapes = [
  { id: 'original', label: '原图比例' },
  { id: 'portrait', label: '竖版 3:4', ratio: 3 / 4 },
  { id: 'landscape', label: '横版 4:3', ratio: 4 / 3 },
  { id: 'square', label: '方形 1:1', ratio: 1 },
]

export function normalizeAdjustment(value) {
  const shape = photoShapes.some(item => item.id === value?.shape) ? value.shape : 'original'
  return {
    offsetX: Math.max(-1, Math.min(1, Number(value?.offsetX) || 0)),
    offsetY: Math.max(-1, Math.min(1, Number(value?.offsetY) || 0)),
    zoom: Math.max(1, Math.min(4, Number(value?.zoom) || 1)),
    shape,
  }
}

export function photoRatio(adjustment, sourceRatio) {
  const shape = photoShapes.find(item => item.id === adjustment.shape)
  return shape?.ratio ?? sourceRatio ?? 1
}

export function coverCrop(adjustment, sourceRatio, frameRatio) {
  const zoom = adjustment.zoom
  const visibleX = Math.min(1, frameRatio / sourceRatio) / zoom
  const visibleY = Math.min(1, sourceRatio / frameRatio) / zoom
  const offsetX = Math.max(-1, Math.min(1, adjustment.offsetX))
  const offsetY = Math.max(-1, Math.min(1, adjustment.offsetY))
  const centerX = .5 + offsetX * (.5 - visibleX / 2)
  const centerY = .5 + offsetY * (.5 - visibleY / 2)
  return {
    repeatX: visibleX,
    repeatY: visibleY,
    offsetX: centerX - visibleX / 2,
    offsetY: 1 - centerY - visibleY / 2,
    width: 100 / visibleX,
    height: 100 / visibleY,
    left: 50 - 100 * centerX / visibleX,
    top: 50 - 100 * centerY / visibleY,
  }
}
