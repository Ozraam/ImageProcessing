/**
 * Corrections de lumière et de couleur, partagées par les outils Réglages et Filtres.
 * Sans DOM : utilisable dans un worker comme sur la page.
 */
import { clamp } from './pixels'

export type Adjustments = {
  /** Exposition en IL (−2 à 2), appliquée en lumière linéaire */
  exposure: number
  /** −100 à 100 pour les réglages suivants */
  brightness: number
  contrast: number
  highlights: number
  shadows: number
  saturation: number
  vibrance: number
  /** froid (−) / chaud (+) */
  temperature: number
  /** vert (−) / magenta (+) */
  tint: number
  /** Niveaux : point noir et point blanc (0–255), gamma (0,3–3) */
  black: number
  white: number
  gamma: number
  /**
   * Courbes facultatives par canal : points [entrée, sortie] entre 0 et 1,
   * appliquées en dernier (virage sépia, teinte des ombres…).
   */
  curves?: { r?: [number, number][]; g?: [number, number][]; b?: [number, number][] }
}

export const NEUTRAL: Adjustments = {
  exposure: 0, brightness: 0, contrast: 0, highlights: 0, shadows: 0,
  saturation: 0, vibrance: 0, temperature: 0, tint: 0,
  black: 0, white: 255, gamma: 1,
}

/** Vrai si les réglages ne changent rien */
export function isNeutral(a: Adjustments): boolean {
  return (Object.keys(NEUTRAL) as (keyof Adjustments)[]).every(k => a[k] === NEUTRAL[k])
    && !(a.curves && (a.curves.r || a.curves.g || a.curves.b))
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
const toSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)

/** Courbe de tons commune aux trois canaux (niveaux, exposition, contraste, luminosité), v entre 0 et 1 */
function tone(v: number, a: Adjustments): number {
  const lo = a.black / 255, hi = Math.max(lo + 1 / 255, a.white / 255)
  v = clamp((v - lo) / (hi - lo))
  if (a.gamma !== 1) v = Math.pow(v, 1 / a.gamma)
  if (a.exposure) v = toSrgb(clamp(toLinear(v) * Math.pow(2, a.exposure)))
  if (a.contrast) {
    const c = a.contrast / 100
    if (c > 0) {
      // courbe en S : les extrêmes ne sont pas écrasés d'un coup
      const k = 1 + c * 4
      const s = (x: number) => 1 / (1 + Math.exp(-k * (x - 0.5)))
      const s0 = s(0), s1 = s(1)
      v = v * (1 - c) + ((s(v) - s0) / (s1 - s0)) * c
    } else {
      v = 0.5 + (v - 0.5) * (1 + c)
    }
  }
  if (a.brightness) v = Math.pow(clamp(v), Math.pow(2, -a.brightness / 100))
  return clamp(v)
}

/** Courbe définie par des points, interpolée linéairement, en table de 256 valeurs (0–1) */
function curveTable(points: [number, number][] | undefined): Float32Array | null {
  if (!points || points.length < 2) return null
  const pts = [...points].sort((p, q) => p[0] - q[0])
  const t = new Float32Array(256)
  let j = 0
  for (let i = 0; i < 256; i++) {
    const x = i / 255
    while (j < pts.length - 2 && x > pts[j + 1]![0]) j++
    const [x0, y0] = pts[j]!, [x1, y1] = pts[j + 1]!
    const f = x1 > x0 ? clamp((x - x0) / (x1 - x0)) : 0
    t[i] = clamp(y0 + (y1 - y0) * f)
  }
  return t
}

const lookup = (t: Float32Array, v: number) => {
  const x = clamp(v) * 255, i = Math.floor(x), f = x - i
  return i >= 255 ? t[255]! : t[i]! + (t[i + 1]! - t[i]!) * f
}

/**
 * Applique les réglages aux pixels RGBA (modifiés sur place).
 * `mix` (0–1) mélange avec l'original : 0 = inchangé, 1 = effet complet.
 */
export function applyAdjustments(d: Uint8ClampedArray, a: Adjustments, mix = 1) {
  if (mix <= 0 || isNeutral(a)) return
  // balance des blancs puis courbe de tons : une table par canal, indexée par la valeur 8 bits
  const t = a.temperature / 100, g = a.tint / 100
  const wb = [1 + 0.22 * t, 1 - 0.18 * g, 1 - 0.22 * t]
  const lut = wb.map(m => {
    const l = new Float32Array(256)
    for (let i = 0; i < 256; i++) l[i] = tone(clamp((i / 255) * m), a)
    return l
  }) as [Float32Array, Float32Array, Float32Array]
  const [lr, lg, lb] = lut
  const cr = curveTable(a.curves?.r), cg = curveTable(a.curves?.g), cb = curveTable(a.curves?.b)
  const sh = a.shadows / 100, hl = a.highlights / 100
  const sat = 1 + a.saturation / 100, vib = a.vibrance / 100

  for (let i = 0; i < d.length; i += 4) {
    const r0 = d[i]!, g0 = d[i + 1]!, b0 = d[i + 2]!
    let r = lr[r0]!, gg = lg[g0]!, b = lb[b0]!

    if (sh || hl) {
      const L = 0.2126 * r + 0.7152 * gg + 0.0722 * b
      const dark = (1 - L) * (1 - L), light = L * L
      const dL = sh * 0.5 * dark * Math.sqrt(L + 0.02) + hl * 0.5 * light * (1 - L * 0.5)
      r += dL
      gg += dL
      b += dL
    }

    if (sat !== 1 || vib) {
      const L = 0.2126 * r + 0.7152 * gg + 0.0722 * b
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b)
      // la vibrance agit surtout sur les couleurs encore ternes
      const k = sat * (1 + vib * (1 - clamp(mx - mn)) * 1.2)
      r = L + (r - L) * k
      gg = L + (gg - L) * k
      b = L + (b - L) * k
    }

    if (cr) r = lookup(cr, r)
    if (cg) gg = lookup(cg, gg)
    if (cb) b = lookup(cb, b)

    if (mix >= 1) {
      d[i] = r * 255
      d[i + 1] = gg * 255
      d[i + 2] = b * 255
    } else {
      d[i] = r0 + (r * 255 - r0) * mix
      d[i + 1] = g0 + (gg * 255 - g0) * mix
      d[i + 2] = b0 + (b * 255 - b0) * mix
    }
  }
}

/**
 * Réglage automatique : étire l'histogramme (niveaux noir et blanc) en ignorant
 * les 0,5 % de pixels les plus sombres et les plus clairs.
 */
export function autoLevels(d: Uint8ClampedArray): { black: number; white: number } {
  const hist = new Uint32Array(256)
  let n = 0
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 16) continue
    hist[Math.round(0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!)]!++
    n++
  }
  if (!n) return { black: 0, white: 255 }
  const cut = n * 0.005
  let acc = 0, black = 0, white = 255
  for (let v = 0; v < 256; v++) { acc += hist[v]!; if (acc > cut) { black = v; break } }
  acc = 0
  for (let v = 255; v >= 0; v--) { acc += hist[v]!; if (acc > cut) { white = v; break } }
  if (white - black < 16) return { black: 0, white: 255 }
  return { black, white }
}
