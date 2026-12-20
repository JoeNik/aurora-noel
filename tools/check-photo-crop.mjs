import assert from 'node:assert/strict'
import { coverCrop, normalizeAdjustment, photoRatio, photoShapes } from '../src/photo-adjustment.js'

const sourceRatios = [.52, .75, 1, 4 / 3, 1.91]
const offsets = [-1, -.63, 0, .42, 1]
const zooms = [1, 1.35, 2.7, 4]
const epsilon = 1e-10

for (const sourceRatio of sourceRatios) {
  for (const shape of photoShapes) {
    for (const zoom of zooms) {
      for (const offsetX of offsets) {
        for (const offsetY of offsets) {
          const adjustment = normalizeAdjustment({ shape: shape.id, zoom, offsetX, offsetY })
          const frameRatio = photoRatio(adjustment, sourceRatio)
          const crop = coverCrop(adjustment, sourceRatio, frameRatio)
          for (const [x, y] of [[0, 0], [.17, .82], [.5, .5], [1, 1]]) {
            const cssSourceX = (x * 100 - crop.left) / crop.width
            const cssSourceY = (y * 100 - crop.top) / crop.height
            const textureSourceX = crop.offsetX + x * crop.repeatX
            const textureSourceY = 1 - (crop.offsetY + (1 - y) * crop.repeatY)
            assert(Math.abs(cssSourceX - textureSourceX) < epsilon, `horizontal crop mismatch for ${shape.id}, ${sourceRatio}, ${zoom}, ${offsetX}`)
            assert(Math.abs(cssSourceY - textureSourceY) < epsilon, `vertical crop mismatch for ${shape.id}, ${sourceRatio}, ${zoom}, ${offsetY}`)
          }
        }
      }
    }
  }
}

console.log('CSS and WebGL crop mappings agree across shapes, zoom, offsets, and oriented image ratios')
