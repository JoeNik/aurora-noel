export function resolveGalleryInteraction({ openedId = null, actualHitId = null, homeHitId = null } = {}) {
  if (openedId) {
    if (actualHitId === openedId || actualHitId == null) return { type: 'close', id: openedId }
    return { type: 'switch', id: actualHitId }
  }

  if (actualHitId) return { type: 'open', id: actualHitId }
  return homeHitId ? { type: 'open', id: homeHitId } : { type: 'none' }
}

export function resolveGalleryStep(ids, openedId, direction) {
  if (!Array.isArray(ids) || ids.length === 0) return null
  const currentIndex = ids.indexOf(openedId)
  if (currentIndex < 0) return null
  const offset = Number.isFinite(direction) ? Math.trunc(direction) : 0
  const targetIndex = ((currentIndex + offset) % ids.length + ids.length) % ids.length
  return ids[targetIndex]
}
