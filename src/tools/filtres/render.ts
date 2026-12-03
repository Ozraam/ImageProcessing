/** Calcul de l'outil Filtres, sans DOM : utilisable dans le worker comme sur la page. */
import { applyAdjustments } from '@/lib/adjust'
import type { Drawable } from '@/lib/canvas'
import { pixelsToCanvas, readPixels } from '@/lib/pixel-task'
import { adjustmentsFor } from './presets'

export type FiltresParams = {
  /** Identifiant du filtre, '' pour l'original */
  preset: string
  /** 0–100 : mélange avec l'original */
  intensity: number
}

export function processFiltres(src: Drawable, p: FiltresParams) {
  const img = readPixels(src)
  const adj = adjustmentsFor(p.preset)
  if (adj) applyAdjustments(img.data, adj, p.intensity / 100)
  return pixelsToCanvas(img)
}
