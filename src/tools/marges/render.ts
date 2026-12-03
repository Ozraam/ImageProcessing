/** Calcul de l'outil Marges & fond, sans DOM : utilisable dans le worker comme sur la page. */
import { context2d, newCanvas, type AnyContext, type Drawable } from '@/lib/canvas'
import type { Frame } from '@/lib/pixel-task'
import { gaussianBlur, premultiply, unpremultiply } from '@/lib/pixels'

export type Fill = 'transparent' | 'couleur' | 'degrade' | 'flou'

export type MargesParams = {
  mode: 'marges' | 'format'
  /** Marges en pixels de l'image, ou en % du grand côté du sujet */
  unit: 'px' | 'pct'
  linked: boolean
  top: number
  right: number
  bottom: number
  left: number
  /** Format cible « largeur:hauteur » et marge minimale (en % du grand côté du sujet) */
  ratio: string
  padding: number
  fill: Fill
  color: string
  color2: string
  angle: number
  /** Fond flou : force (0–100) et assombrissement (0–80 %) */
  blur: number
  dim: number
  /** Recadrer sur les pixels non transparents avant d'ajouter les marges */
  recenter: boolean
  /** Rayon des coins (0–100 % du demi petit côté) et ce qu'on arrondit */
  radius: number
  roundTarget: 'image' | 'resultat'
  /** Boîte englobante des pixels non transparents (0–1), calculée sur la page */
  bbox: [number, number, number, number] | null
}

export const RATIOS = ['1:1', '4:5', '3:4', '2:3', '9:16', '5:4', '4:3', '3:2', '16:9']

export interface Layout {
  /** Taille du résultat */
  W: number
  H: number
  /** Position du sujet dans le résultat */
  x: number
  y: number
  /** Partie de la source gardée */
  sx: number
  sy: number
  sw: number
  sh: number
}

/** Géométrie du résultat en pixels de l'image pleine taille */
export function layout(p: MargesParams, srcW: number, srcH: number): Layout {
  let sx = 0, sy = 0, sw = srcW, sh = srcH
  if (p.recenter && p.bbox) {
    const [bx, by, bw, bh] = p.bbox
    sx = Math.floor(bx * srcW)
    sy = Math.floor(by * srcH)
    sw = Math.max(1, Math.min(srcW - sx, Math.ceil((bx + bw) * srcW) - sx))
    sh = Math.max(1, Math.min(srcH - sy, Math.ceil((by + bh) * srcH) - sy))
  }
  const base = Math.max(sw, sh)
  if (p.mode === 'marges') {
    const m = (v: number) => Math.max(0, Math.round(p.unit === 'px' ? v : (v / 100) * base))
    const t = m(p.top), r = m(p.linked ? p.top : p.right)
    const b = m(p.linked ? p.top : p.bottom), l = m(p.linked ? p.top : p.left)
    return { W: sw + l + r, H: sh + t + b, x: l, y: t, sx, sy, sw, sh }
  }
  const [a, c] = p.ratio.split(':').map(Number) as [number, number]
  const R = a / c, pad = Math.round((p.padding / 100) * base)
  let W = sw + 2 * pad, H = sh + 2 * pad
  if (W / H < R) W = Math.round(H * R)
  else H = Math.round(W / R)
  return { W, H, x: Math.round((W - sw) / 2), y: Math.round((H - sh) / 2), sx, sy, sw, sh }
}

/** Le résultat a-t-il besoin de transparence ? */
export const needsAlpha = (p: MargesParams) =>
  p.fill === 'transparent' || (p.radius > 0 && p.roundTarget === 'resultat')

function roundedRect(x: AnyContext, l: number, t: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2))
  x.beginPath()
  x.moveTo(l + r, t)
  x.arcTo(l + w, t, l + w, t + h, r)
  x.arcTo(l + w, t + h, l, t + h, r)
  x.arcTo(l, t + h, l, t, r)
  x.arcTo(l, t, l + w, t, r)
  x.closePath()
}

/** Plus grand côté de l'aperçu du résultat : de très grandes marges ne doivent pas l'alourdir */
const PREVIEW_MAX = 2000

export function processMarges(src: Drawable, p: MargesParams, f: Frame) {
  const L = layout(p, f.fullW, f.fullH)
  let k = f.scale
  if (f.preview) k = Math.min(k, PREVIEW_MAX / Math.max(L.W, L.H))
  const W = Math.max(1, Math.round(L.W * k)), H = Math.max(1, Math.round(L.H * k))
  const out = newCanvas(W, H)
  const x = context2d(out)
  x.imageSmoothingEnabled = true
  x.imageSmoothingQuality = 'high'
  // rectangle du sujet dans `src` (qui est à l'échelle f.scale)
  const s = f.scale
  const crop = [L.sx * s, L.sy * s, L.sw * s, L.sh * s] as const

  if (p.fill === 'couleur') {
    x.fillStyle = p.color
    x.fillRect(0, 0, W, H)
  } else if (p.fill === 'degrade') {
    const a = (p.angle * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a)
    const half = (Math.abs(dx) * W + Math.abs(dy) * H) / 2
    const g = x.createLinearGradient(W / 2 - dx * half, H / 2 - dy * half, W / 2 + dx * half, H / 2 + dy * half)
    g.addColorStop(0, p.color)
    g.addColorStop(1, p.color2)
    x.fillStyle = g
    x.fillRect(0, 0, W, H)
  } else if (p.fill === 'flou') {
    // l'image elle-même, agrandie pour couvrir le fond, floutée à petite échelle puis agrandie
    const sw = Math.max(1, Math.round(W / 8)), sh = Math.max(1, Math.round(H / 8))
    const small = newCanvas(sw, sh)
    const sx = context2d(small)
    sx.imageSmoothingEnabled = true
    sx.imageSmoothingQuality = 'high'
    const cover = Math.max(sw / crop[2], sh / crop[3])
    const dw = crop[2] * cover, dh = crop[3] * cover
    sx.drawImage(src, ...crop, (sw - dw) / 2, (sh - dh) / 2, dw, dh)
    const img = sx.getImageData(0, 0, sw, sh)
    const sigma = (p.blur / 100) * Math.max(sw, sh) * 0.04
    unpremultiply(gaussianBlur(premultiply(img.data), sw, sh, sigma), img.data)
    sx.putImageData(img, 0, 0)
    x.drawImage(small, 0, 0, W, H)
    if (p.dim > 0) {
      x.fillStyle = `rgba(0,0,0,${p.dim / 100})`
      x.fillRect(0, 0, W, H)
    }
  }

  const dx = L.x * k, dy = L.y * k, dw = L.sw * k, dh = L.sh * k
  if (p.radius > 0 && p.roundTarget === 'image') {
    x.save()
    roundedRect(x, dx, dy, dw, dh, (p.radius / 100) * Math.min(dw, dh) / 2)
    x.clip()
    x.drawImage(src, ...crop, dx, dy, dw, dh)
    x.restore()
  } else {
    x.drawImage(src, ...crop, dx, dy, dw, dh)
  }

  if (p.radius > 0 && p.roundTarget === 'resultat') {
    x.globalCompositeOperation = 'destination-in'
    roundedRect(x, 0, 0, W, H, (p.radius / 100) * Math.min(W, H) / 2)
    x.fillStyle = '#000'
    x.fill()
    x.globalCompositeOperation = 'source-over'
  }
  return out
}
