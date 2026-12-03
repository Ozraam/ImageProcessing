/** Calcul de l'outil Vignettage & grain, sans DOM : utilisable dans le worker comme sur la page. */
import type { Drawable } from '@/lib/canvas'
import { pixelsToCanvas, readPixels, type Frame } from '@/lib/pixel-task'
import { smoothstep, valueNoise } from '@/lib/pixels'

export type VignettageParams = {
  /** Vignettage : intensité, taille et douceur (0–100), couleur, centre (0–1) */
  vignette: number
  size: number
  softness: number
  color: 'noir' | 'blanc'
  vx: number
  vy: number
  /** Grain : quantité et taille (0–100), coloré ou monochrome, graine du tirage */
  grain: number
  grainSize: number
  grainColor: boolean
  seed: number
}

/**
 * Taille d'un grain en pixels de l'image pleine taille : proportionnelle à
 * l'image, pour que le grain ait la même allure quelle que soit sa définition.
 */
export const grainCell = (size: number, w: number, h: number) =>
  ((0.4 + (size / 100) * 3.6) * Math.max(w, h)) / 2000

export function processVignettage(src: Drawable, p: VignettageParams, f: Frame) {
  const img = readPixels(src)
  const { width: w, height: h, data: d } = img
  const vig = p.vignette / 100, grain = p.grain / 100
  if (vig <= 0 && grain <= 0) return pixelsToCanvas(img)

  const hw = f.fullW / 2, hh = f.fullH / 2
  const cx = p.vx * f.fullW, cy = p.vy * f.fullH
  // d = 1 au milieu des bords, ≈ 1,41 dans les coins
  const inner = 0.1 + (p.size / 100) * 0.9
  const outer = inner + 0.08 + (p.softness / 100) * 1.0
  const white = p.color === 'blanc'

  const cell = grainCell(p.grainSize, f.fullW, f.fullH)
  // un grain plus fin qu'un pixel de l'aperçu se moyenne à l'écran : on atténue d'autant
  const amp = grain * 70 * Math.min(1, cell * f.scale)
  const seed = p.seed | 0

  for (let j = 0; j < h; j++) {
    const Y = f.oy + (j + 0.5) / f.scale
    const gy = Y / cell
    const dy = (Y - cy) / hh
    for (let i = 0; i < w; i++) {
      const o = (j * w + i) * 4
      if (d[o + 3] === 0) continue
      const X = f.ox + (i + 0.5) / f.scale
      let r = d[o]!, g = d[o + 1]!, b = d[o + 2]!

      if (vig > 0) {
        const dx = (X - cx) / hw
        const t = smoothstep(inner, outer, Math.sqrt(dx * dx + dy * dy)) * vig
        if (t > 0) {
          if (white) {
            r += (255 - r) * t
            g += (255 - g) * t
            b += (255 - b) * t
          } else {
            const k = 1 - t
            r *= k
            g *= k
            b *= k
          }
        }
      }

      if (amp > 0) {
        const gx = X / cell
        const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
        // le grain se voit surtout dans les tons moyens, peu dans les noirs et les blancs purs
        const a = amp * (1 - 0.7 * (2 * L - 1) * (2 * L - 1))
        const n = valueNoise(gx, gy, seed)
        if (p.grainColor) {
          r += a * (n * 0.5 + valueNoise(gx, gy, seed + 101) * 0.6)
          g += a * (n * 0.5 + valueNoise(gx, gy, seed + 202) * 0.6)
          b += a * (n * 0.5 + valueNoise(gx, gy, seed + 303) * 0.6)
        } else {
          r += a * n
          g += a * n
          b += a * n
        }
      }

      d[o] = r
      d[o + 1] = g
      d[o + 2] = b
    }
  }
  return pixelsToCanvas(img)
}
