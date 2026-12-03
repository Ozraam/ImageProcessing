/**
 * Calculs sur les pixels, sans DOM : utilisables dans un worker comme sur la page.
 * Les tampons « Float32 » sont en RGBA prémultiplié (couleur × alpha, 0–255) :
 * flouter une image transparente ne fait alors pas apparaître de halo sombre.
 */

export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v)

export function smoothstep(a: number, b: number, v: number) {
  if (a === b) return v < a ? 0 : 1
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** RGBA 8 bits → Float32 prémultiplié */
export function premultiply(d: Uint8ClampedArray): Float32Array {
  const out = new Float32Array(d.length)
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]!, k = a / 255
    out[i] = d[i]! * k
    out[i + 1] = d[i + 1]! * k
    out[i + 2] = d[i + 2]! * k
    out[i + 3] = a
  }
  return out
}

/** Float32 prémultiplié → RGBA 8 bits (dans `out`) */
export function unpremultiply(f: Float32Array, out: Uint8ClampedArray) {
  for (let i = 0; i < f.length; i += 4) {
    const a = f[i + 3]!
    if (a <= 0.01) {
      out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0
      continue
    }
    const k = 255 / a
    out[i] = f[i]! * k
    out[i + 1] = f[i + 1]! * k
    out[i + 2] = f[i + 2]! * k
    out[i + 3] = a
  }
}

/** Rayons de trois flous « boîte » successifs équivalents à un flou gaussien d'écart-type `sigma` */
function boxesForGauss(sigma: number, n = 3): number[] {
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1)
  let wl = Math.floor(wIdeal)
  if (wl % 2 === 0) wl--
  const wu = wl + 2
  const mIdeal = (12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4)
  const m = Math.round(mIdeal)
  const sizes: number[] = []
  for (let i = 0; i < n; i++) sizes.push(((i < m ? wl : wu) - 1) / 2)
  return sizes
}

function boxH(s: Float32Array, d: Float32Array, w: number, h: number, r: number) {
  const inv = 1 / (r + r + 1), last = w - 1
  for (let y = 0; y < h; y++) {
    const row = y * w * 4
    for (let c = 0; c < 4; c++) {
      let acc = 0
      for (let k = -r; k <= r; k++) acc += s[row + (k < 0 ? 0 : k > last ? last : k) * 4 + c]!
      for (let x = 0; x < w; x++) {
        d[row + x * 4 + c] = acc * inv
        const add = x + r + 1, sub = x - r
        acc += s[row + (add > last ? last : add) * 4 + c]! - s[row + (sub < 0 ? 0 : sub) * 4 + c]!
      }
    }
  }
}

function boxV(s: Float32Array, d: Float32Array, w: number, h: number, r: number) {
  const inv = 1 / (r + r + 1), last = h - 1, stride = w * 4
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < 4; c++) {
      const col = x * 4 + c
      let acc = 0
      for (let k = -r; k <= r; k++) acc += s[(k < 0 ? 0 : k > last ? last : k) * stride + col]!
      for (let y = 0; y < h; y++) {
        d[y * stride + col] = acc * inv
        const add = y + r + 1, sub = y - r
        acc += s[(add > last ? last : add) * stride + col]! - s[(sub < 0 ? 0 : sub) * stride + col]!
      }
    }
  }
}

/**
 * Flou gaussien approché (trois flous boîte, en O(n) quel que soit le rayon).
 * Renvoie un nouveau tampon ; `src` n'est pas modifié.
 */
export function gaussianBlur(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const a = new Float32Array(src)
  if (sigma < 0.3) return a
  const b = new Float32Array(src.length)
  for (const r of boxesForGauss(sigma)) {
    const rr = Math.round(r)
    if (rr < 1) continue
    boxH(a, b, w, h, rr)
    boxV(b, a, w, h, rr)
  }
  return a
}

/* ---------- bruit pseudo-aléatoire reproductible ---------- */

/** Entier → [0, 1[, reproductible (même graine = même tirage) */
export function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * Bruit de valeur lissé, centré sur 0 (environ −1 à 1), défini en coordonnées
 * de « cellules » : une même position donne la même valeur quelle que soit la
 * résolution à laquelle on l'échantillonne.
 */
export function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y)
  let fx = x - ix, fy = y - iy
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const a = hash3(ix, iy, seed), b = hash3(ix + 1, iy, seed)
  const c = hash3(ix, iy + 1, seed), d = hash3(ix + 1, iy + 1, seed)
  const v = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
  return v * 2 - 1
}
