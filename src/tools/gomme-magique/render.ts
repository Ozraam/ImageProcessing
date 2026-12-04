/** Calcul de la Gomme magique, sans DOM : utilisable dans le worker comme sur la page. */
import type { Drawable } from '@/lib/canvas'
import { pixelsToCanvas, readPixels, type Frame } from '@/lib/pixel-task'

/** Un clic sur l'aperçu : position (0–1 dans l'image), tolérance (0–100), zone contiguë ou toute l'image */
export type GommeClick = { x: number; y: number; tol: number; global: boolean }

export type GommeParams = {
  clicks: GommeClick[]
  /** Adoucissement du bord, en pixels de l'image pleine taille (0–10) */
  feather: number
  /** Retire le liseré de couleur du fond sur les pixels du bord */
  defringe: boolean
}

/** Écart de couleur (0–255) qui correspond à une tolérance (0–100) */
export const tolDistance = (tol: number) => tol * 1.6

export function processGomme(src: Drawable, p: GommeParams, f: Frame) {
  const img = readPixels(src)
  if (!p.clicks.length) return pixelsToCanvas(img)
  const { width: w, height: h, data: d } = img
  const N = w * h
  /** 1 = gardé, 0 = effacé */
  const keep = new Float32Array(N).fill(1)
  const region = new Uint8Array(N)
  const stack = new Int32Array(N)
  // épaisseur du liseré traité par le défrangeage, en pixels de la source reçue
  const band = Math.max(1, Math.round(1.5 * f.scale))

  for (const c of p.clicks) {
    const sx = Math.min(w - 1, Math.max(0, Math.floor(c.x * w)))
    const sy = Math.min(h - 1, Math.max(0, Math.floor(c.y * h)))
    const so = (sy * w + sx) * 4
    if (d[so + 3] === 0) continue // clic sur une zone déjà transparente
    const br = d[so]!, bg = d[so + 1]!, bb = d[so + 2]!
    const T = tolDistance(c.tol)
    const T2 = T * T * 3
    const near = (i: number) => {
      const o = i * 4
      if (d[o + 3] === 0) return false
      const dr = d[o]! - br, dg = d[o + 1]! - bg, db = d[o + 2]! - bb
      return dr * dr + dg * dg + db * db <= T2
    }

    region.fill(0)
    if (c.global) {
      for (let i = 0; i < N; i++) if (near(i)) region[i] = 1
    } else {
      // remplissage par diffusion (4 voisins), chaque pixel n'entre qu'une fois dans la pile
      let top = 0
      const s0 = sy * w + sx
      region[s0] = 1
      stack[top++] = s0
      while (top) {
        const i = stack[--top]!, x = i % w
        if (x > 0 && !region[i - 1] && near(i - 1)) { region[i - 1] = 1; stack[top++] = i - 1 }
        if (x < w - 1 && !region[i + 1] && near(i + 1)) { region[i + 1] = 1; stack[top++] = i + 1 }
        if (i >= w && !region[i - w] && near(i - w)) { region[i - w] = 1; stack[top++] = i - w }
        if (i < N - w && !region[i + w] && near(i + w)) { region[i + w] = 1; stack[top++] = i + w }
      }
    }
    for (let i = 0; i < N; i++) if (region[i]) keep[i] = 0

    if (p.defringe) {
      // liseré : pixels voisins de la zone effacée (dilatation de `band` pixels, marqués 2)
      for (let k = 0; k < band; k++) {
        const mark = k + 2
        const prev = mark - 1
        for (let i = 0; i < N; i++) {
          if (region[i]) continue
          const x = i % w
          if ((x > 0 && region[i - 1] === prev) || (x < w - 1 && region[i + 1] === prev)
            || (i >= w && region[i - w] === prev) || (i < N - w && region[i + w] === prev)) region[i] = mark
        }
      }
      // un pixel du bord est un mélange du sujet et du fond : on estime la part du sujet
      // d'après l'écart au fond, puis on retire la couleur du fond (« démélange »)
      const lo = T, hi = T + 40 + T * 0.6
      for (let i = 0; i < N; i++) {
        if (region[i]! < 2) continue
        const o = i * 4
        const dr = d[o]! - br, dg = d[o + 1]! - bg, db = d[o + 2]! - bb
        const dist = Math.sqrt((dr * dr + dg * dg + db * db) / 3)
        const a = dist <= lo ? 0 : dist >= hi ? 1 : (dist - lo) / (hi - lo)
        if (a >= 1) continue
        if (a > 0.02) {
          d[o] = br + dr / a
          d[o + 1] = bg + dg / a
          d[o + 2] = bb + db / a
        }
        if (a < keep[i]!) keep[i] = a
      }
    }
  }

  // adoucissement vers l'intérieur : le bord s'estompe sans faire revenir le fond
  const r = Math.round(p.feather * f.scale)
  if (r >= 1) {
    const soft = boxBlur(keep, w, h, r)
    for (let i = 0; i < N; i++) if (soft[i]! < keep[i]!) keep[i] = soft[i]!
  }

  for (let i = 0; i < N; i++) {
    const k = keep[i]!
    if (k < 1) d[i * 4 + 3] = d[i * 4 + 3]! * k
  }
  return pixelsToCanvas(img)
}

/** Flou « boîte » répété deux fois (proche d'un flou gaussien), sur un canal */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const a = Float32Array.from(src)
  const b = new Float32Array(src.length)
  const pass = (s: Float32Array, t: Float32Array, len: number, count: number, stride: number, step: number) => {
    const span = 2 * r + 1
    for (let c = 0; c < count; c++) {
      const base = c * stride
      let sum = 0
      for (let k = -r; k <= r; k++) sum += s[base + Math.min(len - 1, Math.max(0, k)) * step]!
      for (let i = 0; i < len; i++) {
        t[base + i * step] = sum / span
        sum += s[base + Math.min(len - 1, i + r + 1) * step]! - s[base + Math.max(0, i - r) * step]!
      }
    }
  }
  for (let k = 0; k < 2; k++) {
    pass(a, b, w, h, w, 1)
    pass(b, a, h, w, 1, w)
  }
  return a
}
