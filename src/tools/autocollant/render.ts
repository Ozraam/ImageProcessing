/**
 * Calcul de l'Autocollant, sans DOM : utilisable dans le worker comme sur la page.
 * Toutes les tailles sont relatives au sujet (son plus grand côté) : l'aperçu réduit
 * et l'export pleine taille ont la même allure sans passer par `frame.scale`.
 */
import { context2d, newCanvas, type AnyCanvas, type Drawable } from '@/lib/canvas'
import { INF, boxBlurAlpha, edt, fillHoles } from '@/lib/mask'
import { readPixels } from '@/lib/pixel-task'
import { clamp } from '@/lib/pixels'

export type AutocollantParams = {
  /** Contour : épaisseur et arrondi des creux (0–100), couleur, trous bouchés */
  border: number
  smooth: number
  color: string
  holes: boolean
  /** Reflet vinyle (0–100) */
  gloss: number
  /** Ombre portée : opacité, flou, distance (0–100) */
  shadow: number
  shadowBlur: number
  shadowDist: number
  /** Coin décollé en bas à droite (0 = aucun) */
  peel: number
}

const hex = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16) || 0,
  parseInt(h.slice(3, 5), 16) || 0,
  parseInt(h.slice(5, 7), 16) || 0,
]

/** Seuil d'opacité à partir duquel un pixel fait partie du sujet */
const SUBJECT_ALPHA = 40

export function processAutocollant(src: Drawable, p: AutocollantParams): AnyCanvas {
  const img = readPixels(src)
  const { width: sw, height: sh, data: sd } = img

  // boîte englobante du sujet
  let x0 = sw, y0 = sh, x1 = -1, y1 = -1
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (sd[(y * sw + x) * 4 + 3]! > SUBJECT_ALPHA) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = sw - 1; y1 = sh - 1 } // rien d'opaque : on garde tout
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1
  const L = Math.max(bw, bh)

  const R = (p.border / 100) * 0.09 * L
  const S = (p.smooth / 100) * 0.05 * L
  const blur = (p.shadowBlur / 100) * 0.05 * L
  const dist = (p.shadowDist / 100) * 0.05 * L
  const pad = Math.ceil(R + S + 3 + (p.shadow > 0 ? blur * 1.8 + dist : 0) + 0.02 * L)
  const W = bw + 2 * pad, H = bh + 2 * pad, N = W * H

  // sujet recalé dans la planche
  const sp = new Uint8ClampedArray(N * 4)
  for (let y = 0; y < bh; y++) {
    const from = ((y + y0) * sw + x0) * 4
    sp.set(sd.subarray(from, from + bw * 4), ((y + pad) * W + pad) * 4)
  }

  // masque du sujet, puis champ de distance signé du bord du sticker (positif à l'intérieur)
  const m = new Uint8Array(N)
  for (let i = 0; i < N; i++) m[i] = sp[i * 4 + 3]! > SUBJECT_ALPHA ? 1 : 0
  if (p.holes) fillHoles(m, W, H)
  const g = new Float32Array(N)
  for (let i = 0; i < N; i++) g[i] = m[i] ? 0 : INF
  edt(g, W, H)
  let e: Float32Array
  if (S >= 0.5) {
    // fermeture : dilaté de R + S puis érodé de S → les creux s'arrondissent
    const g2 = new Float32Array(N), lim = R + S
    for (let i = 0; i < N; i++) g2[i] = g[i]! <= lim ? INF : 0
    edt(g2, W, H)
    for (let i = 0; i < N; i++) g2[i] = g2[i]! - S
    e = g2
  } else {
    for (let i = 0; i < N; i++) g[i] = R - g[i]!
    e = g
  }

  // composition : contour (légèrement ombré au bord) + sujet + reflet
  const [cr, cg, cb] = hex(p.color)
  const out = new ImageData(W, H), op = out.data
  const rim = Math.max(1, 0.012 * L)
  const gl = p.gloss / 100
  let tmax = -Infinity // point du sticker le plus en bas à droite (pour le coin décollé)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, k = i * 4
      const ev = e[i]!
      const P = ev <= -0.5 ? 0 : ev >= 0.5 ? 1 : ev + 0.5
      const a = sp[k + 3]! / 255
      if (P === 0 && a === 0) continue
      if (P > 0.5 && x + y > tmax) tmax = x + y
      const shade = 1 - 0.1 * (1 - clamp(ev / rim))
      const wP = P * (1 - a)
      const oa = a + wP
      let r = (sp[k]! * a + cr * shade * wP) / oa
      let gg = (sp[k + 1]! * a + cg * shade * wP) / oa
      let b = (sp[k + 2]! * a + cb * shade * wP) / oa
      if (gl > 0) {
        // bande brillante en diagonale, un filet plus fin, et un voile plus clair en haut à gauche
        const u = (x - 0.55 * y) / W
        const band = Math.exp(-(((u - 0.12) / 0.09) ** 2)) * 0.32 + Math.exp(-(((u - 0.3) / 0.018) ** 2)) * 0.22
        const sheen = 0.08 * (1 - (x + y) / (W + H))
        const t = clamp(gl * (band + sheen))
        r += (255 - r) * t
        gg += (255 - gg) * t
        b += (255 - b) * t
      }
      op[k] = r
      op[k + 1] = gg
      op[k + 2] = b
      op[k + 3] = oa * 255
    }
  }
  const sticker = newCanvas(W, H)
  context2d(sticker).putImageData(out, 0, 0)

  // coin décollé : la partie au-delà de la pliure est retournée par-dessus le sticker
  let body: AnyCanvas = sticker
  let flap: AnyCanvas | null = null
  if (p.peel > 0 && Number.isFinite(tmax)) {
    const k = tmax - (p.peel / 100) * 0.42 * L // pliure : droite x + y = k
    const M = 4 * (W + H)
    const corner = (c: ReturnType<typeof context2d>) => {
      c.beginPath()
      c.moveTo(k + M, -M)
      c.lineTo(k - M, M)
      c.lineTo(k + M, M)
      c.closePath()
    }
    body = newCanvas(W, H)
    const bx = context2d(body)
    bx.drawImage(sticker, 0, 0)
    bx.globalCompositeOperation = 'destination-out'
    corner(bx)
    bx.fill()

    // partie pliée, retournée par symétrie autour de la pliure, vue de dos (papier siliconé)
    const cut = newCanvas(W, H), cx = context2d(cut)
    cx.drawImage(sticker, 0, 0)
    cx.globalCompositeOperation = 'destination-in'
    corner(cx)
    cx.fill()
    flap = newCanvas(W, H)
    const fx = context2d(flap)
    fx.setTransform(0, -1, -1, 0, k, k)
    fx.drawImage(cut, 0, 0)
    fx.setTransform(1, 0, 0, 1, 0, 0)
    fx.globalCompositeOperation = 'source-in'
    const tip = (k - (tmax - k)) / 2 // le bout du rabat, revenu sur le sticker
    const grad = fx.createLinearGradient(k / 2, k / 2, tip, tip)
    grad.addColorStop(0, '#c9c6bf')
    grad.addColorStop(0.35, '#eceae4')
    grad.addColorStop(1, '#fbfaf7')
    fx.fillStyle = grad
    fx.fillRect(0, 0, W, H)
  }

  const res = newCanvas(W, H), rx = context2d(res)
  if (p.shadow > 0) {
    const sil = newCanvas(W, H), sx = context2d(sil)
    sx.drawImage(body, 0, 0)
    if (flap) sx.drawImage(flap, 0, 0)
    rx.globalAlpha = p.shadow / 100
    rx.drawImage(blurredShadow(sil, blur), dist * 0.35, dist)
    rx.globalAlpha = 1
  }
  rx.drawImage(body, 0, 0)
  if (flap) {
    // le rabat fait une petite ombre sur le sticker
    rx.globalAlpha = 0.35
    rx.drawImage(blurredShadow(flap, Math.max(1, 0.008 * L)), -0.004 * L, -0.004 * L)
    rx.globalAlpha = 1
    rx.drawImage(flap, 0, 0)
  }
  return res
}

/** Silhouette noire floutée (réduite puis agrandie : rapide même pour un grand flou) */
function blurredShadow(src: AnyCanvas, blur: number): AnyCanvas {
  const W = src.width, H = src.height
  const kd = Math.max(1, blur / 6)
  const w = Math.max(1, Math.ceil(W / kd)), h = Math.max(1, Math.ceil(H / kd))
  const small = newCanvas(w, h)
  const sx = (small as HTMLCanvasElement).getContext('2d', { willReadFrequently: true })!
  sx.drawImage(src, 0, 0, w, h)
  sx.globalCompositeOperation = 'source-in'
  sx.fillStyle = '#000'
  sx.fillRect(0, 0, w, h)
  const d = sx.getImageData(0, 0, w, h)
  boxBlurAlpha(d.data, w, h, Math.round(blur / kd / 1.7))
  sx.putImageData(d, 0, 0)
  const out = newCanvas(W, H), ox = context2d(out)
  ox.imageSmoothingQuality = 'high'
  ox.drawImage(small, 0, 0, w * kd, h * kd)
  return out
}
