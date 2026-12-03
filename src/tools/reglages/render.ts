/** Calcul de l'outil Réglages, sans DOM : utilisable dans le worker comme sur la page. */
import { applyAdjustments, type Adjustments } from '@/lib/adjust'
import type { Drawable } from '@/lib/canvas'
import { pixelsToCanvas, readPixels } from '@/lib/pixel-task'

export function processReglages(src: Drawable, params: Adjustments) {
  const img = readPixels(src)
  applyAdjustments(img.data, params)
  return pixelsToCanvas(img)
}
