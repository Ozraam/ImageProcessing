/** Statistiques d'une image, sans DOM : calculées dans le worker (ou sur la page en repli). */
import { newCanvas } from '@/lib/canvas'

export interface StatsRequest {
  blob: Blob
  width: number
  height: number
}

export interface Stats {
  /** Histogrammes (256 cases) : rouge, vert, bleu, luminance — pixels non transparents seulement */
  r: number[]
  g: number[]
  b: number[]
  l: number[]
  /** Nombre de pixels analysés, dont partiellement et totalement transparents */
  pixels: number
  translucent: number
  transparent: number
  /** Couleurs distinctes (RVB, sans tenir compte de l'opacité) */
  colors: number
  /** Couleur moyenne des pixels visibles */
  mean: [number, number, number]
  /** Vrai si l'image a été réduite pour l'analyse (très grande image) */
  sampled: boolean
}

/** Au-delà, l'analyse se fait sur une version réduite (mémoire) */
const MAX_PIXELS = 40_000_000

export async function computeStats(req: StatsRequest): Promise<Stats> {
  const k = Math.min(1, Math.sqrt(MAX_PIXELS / (req.width * req.height)))
  const w = Math.max(1, Math.round(req.width * k)), h = Math.max(1, Math.round(req.height * k))
  const bmp = k < 1
    ? await createImageBitmap(req.blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })
    : await createImageBitmap(req.blob)
  const c = newCanvas(bmp.width, bmp.height)
  const x = (c as OffscreenCanvas).getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D
  x.drawImage(bmp, 0, 0)
  bmp.close()
  const d = x.getImageData(0, 0, c.width, c.height).data

  const r = new Uint32Array(256), g = new Uint32Array(256), b = new Uint32Array(256), l = new Uint32Array(256)
  const seen = new Uint8Array(1 << 21) // un bit par couleur 24 bits
  let colors = 0, translucent = 0, transparent = 0
  let sr = 0, sg = 0, sb = 0, vis = 0
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]!
    if (a < 255) {
      translucent++
      if (a === 0) { transparent++; continue }
    }
    const R = d[i]!, G = d[i + 1]!, B = d[i + 2]!
    r[R]!++
    g[G]!++
    b[B]!++
    l[Math.round(0.2126 * R + 0.7152 * G + 0.0722 * B)]!++
    sr += R; sg += G; sb += B; vis++
    const key = (R << 16) | (G << 8) | B, byte = key >> 3, bit = 1 << (key & 7)
    if (!(seen[byte]! & bit)) { seen[byte] = seen[byte]! | bit; colors++ }
  }
  return {
    r: [...r], g: [...g], b: [...b], l: [...l],
    pixels: d.length / 4, translucent, transparent, colors,
    mean: vis ? [Math.round(sr / vis), Math.round(sg / vis), Math.round(sb / vis)] : [0, 0, 0],
    sampled: k < 1,
  }
}
