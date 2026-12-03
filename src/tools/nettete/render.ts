/** Calcul de l'outil Netteté & flou, sans DOM : utilisable dans le worker comme sur la page. */
import type { Drawable } from '@/lib/canvas'
import { pixelsToCanvas, readPixels, type Frame } from '@/lib/pixel-task'
import { gaussianBlur, premultiply, smoothstep, unpremultiply } from '@/lib/pixels'

export type BlurMode = 'aucun' | 'global' | 'cercle' | 'bande'

export type NetteteParams = {
  /** Accentuation (masque flou) : force en %, rayon en px de l'image pleine taille, seuil 0–255 */
  sharpen: number
  radius: number
  threshold: number
  blur: BlurMode
  /** Force du flou, 0–100 (100 = 2 % du grand côté de l'image) */
  blurAmount: number
  /** Zone nette (flou d'objectif) : centre en 0–1, taille et transition en % du petit côté, angle en degrés */
  cx: number
  cy: number
  size: number
  feather: number
  angle: number
}

/** Écart-type du flou en pixels de l'image pleine taille */
export const blurSigma = (amount: number, w: number, h: number) => (amount / 100) * 0.02 * Math.max(w, h)

/** Géométrie de la zone nette, en pixels de l'image pleine taille */
export function zoneGeometry(p: NetteteParams, W: number, H: number) {
  const m = Math.min(W, H)
  const inner = (p.size / 100) * m * 0.5
  const outer = inner + Math.max(1, (p.feather / 100) * m * 0.6)
  return { x: p.cx * W, y: p.cy * H, inner, outer, angle: (p.angle * Math.PI) / 180 }
}

export function processNettete(src: Drawable, p: NetteteParams, f: Frame) {
  const img = readPixels(src)
  const { width: w, height: h, data } = img
  const sharpen = p.sharpen > 0
  const blur = p.blur !== 'aucun' && p.blurAmount > 0
  if (!sharpen && !blur) return pixelsToCanvas(img)

  let buf = premultiply(data)

  if (sharpen) {
    // masque flou : on ajoute la différence entre l'image et sa version floutée
    const soft = gaussianBlur(buf, w, h, Math.max(0.3, p.radius * f.scale))
    const amount = p.sharpen / 100, th = p.threshold
    for (let i = 0; i < buf.length; i += 4) {
      const dr = buf[i]! - soft[i]!, dg = buf[i + 1]! - soft[i + 1]!, db = buf[i + 2]! - soft[i + 2]!
      // le seuil épargne les zones unies (peau, ciel) où l'accentuation ferait ressortir le bruit
      const dl = Math.abs(0.2126 * dr + 0.7152 * dg + 0.0722 * db)
      const k = th > 0 ? amount * smoothstep(th * 0.5, th, dl) : amount
      if (!k) continue
      const a = buf[i + 3]!
      buf[i] = Math.min(a, Math.max(0, buf[i]! + dr * k))
      buf[i + 1] = Math.min(a, Math.max(0, buf[i + 1]! + dg * k))
      buf[i + 2] = Math.min(a, Math.max(0, buf[i + 2]! + db * k))
    }
  }

  if (blur) {
    const sigma = blurSigma(p.blurAmount, f.fullW, f.fullH) * f.scale
    if (p.blur === 'global') {
      buf = gaussianBlur(buf, w, h, sigma)
    } else {
      // flou progressif : deux niveaux de flou mélangés selon la distance à la zone nette
      const mid = gaussianBlur(buf, w, h, sigma / 3)
      const full = gaussianBlur(buf, w, h, sigma)
      const z = zoneGeometry(p, f.fullW, f.fullH)
      const nx = -Math.sin(z.angle), ny = Math.cos(z.angle)
      for (let j = 0; j < h; j++) {
        const Y = f.oy + (j + 0.5) / f.scale - z.y
        for (let i = 0; i < w; i++) {
          const X = f.ox + (i + 0.5) / f.scale - z.x
          const d = p.blur === 'cercle' ? Math.hypot(X, Y) : Math.abs(X * nx + Y * ny)
          const t = smoothstep(z.inner, z.outer, d)
          if (t <= 0) continue
          const o = (j * w + i) * 4
          for (let c = 0; c < 4; c++) {
            const s = buf[o + c]!, m = mid[o + c]!, b = full[o + c]!
            buf[o + c] = t < 0.5 ? s + (m - s) * t * 2 : m + (b - m) * (t - 0.5) * 2
          }
        }
      }
    }
  }

  unpremultiply(buf, data)
  return pixelsToCanvas(img)
}
