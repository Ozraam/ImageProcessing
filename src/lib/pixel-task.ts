/**
 * Socle commun des outils qui transforment l'image pixel par pixel
 * (Réglages, Filtres, Netteté, Vignettage, Marges) :
 * le même calcul sert à l'aperçu réduit et à l'export pleine taille,
 * dans un Web Worker (avec repli sur la page, voir `task-worker.ts`).
 *
 * Un outil fournit seulement `process(source, réglages, échelle) → canvas`.
 */
import { encodeCanvas, newCanvas, context2d, type AnyCanvas, type Drawable } from './canvas'
import { serveTasks, TaskClient } from './task-worker'

export interface PixelRequest<P> {
  /** Identifiant de l'image source (pour ne la décoder qu'une fois) */
  srcId: string
  blob: Blob
  /** Dimensions de la source en pleine taille */
  width: number
  height: number
  /** Plus grand côté de la source décodée ; 0 = pleine taille */
  maxSide: number
  params: P
  /**
   * Facultatif : ne traiter qu'une zone de l'image, en pleine résolution
   * (loupe à 100 %). Coordonnées entre 0 et 1. `maxSide` est alors ignoré.
   */
  region?: Region
  /** Format du fichier à produire ; absent : une ImageBitmap pour l'aperçu */
  encode?: { type: string; quality?: number }
}

export interface Region {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Où se trouvent les pixels reçus par le calcul dans l'image pleine taille :
 * le pixel (i, j) de la source correspond au point (ox + i / scale, oy + j / scale).
 */
export interface Frame {
  /** taille de la source reçue / taille pleine : multiplier les rayons, marges… par `scale` */
  scale: number
  ox: number
  oy: number
  fullW: number
  fullH: number
  /** Vrai pour un aperçu (pas de fichier demandé) */
  preview: boolean
}

export interface PixelResponse {
  bitmap?: ImageBitmap
  blob?: Blob
}

/**
 * Calcul d'un outil. Les rayons, tailles de grain, marges exprimés en pixels de
 * l'image pleine taille doivent être multipliés par `frame.scale` pour que
 * l'aperçu réduit ressemble à l'export.
 */
export type PixelProcess<P> = (src: Drawable, params: P, frame: Frame) => AnyCanvas | Promise<AnyCanvas>

/** Taille de la source décodée pour une demande */
export function decodedSize(req: { width: number; height: number; maxSide: number; region?: Region }): [number, number] {
  const k = req.maxSide > 0 && !req.region ? Math.min(1, req.maxSide / Math.max(req.width, req.height)) : 1
  return [Math.max(1, Math.round(req.width * k)), Math.max(1, Math.round(req.height * k))]
}

/**
 * Garde les deux dernières sources décodées (l'aperçu et la pleine taille) :
 * les réglages changent souvent, l'image rarement.
 */
export function pixelDecoder() {
  const cache = new Map<string, Promise<ImageBitmap>>()
  return (req: PixelRequest<unknown>): Promise<ImageBitmap> => {
    const [w, h] = decodedSize(req)
    const key = `${req.srcId}|${w}x${h}`
    let bmp = cache.get(key)
    if (!bmp) {
      bmp = (w === req.width && h === req.height
        ? createImageBitmap(req.blob)
        : createImageBitmap(req.blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })
      ).catch(err => {
        cache.delete(key)
        throw err
      })
      cache.set(key, bmp)
      while (cache.size > 2) {
        const oldest = cache.keys().next().value as string
        cache.get(oldest)?.then(b => b.close()).catch(() => {})
        cache.delete(oldest)
      }
    } else {
      // remet la clé en dernière position (la plus récente)
      cache.delete(key)
      cache.set(key, bmp)
    }
    return bmp
  }
}

async function toBitmap(c: AnyCanvas): Promise<ImageBitmap> {
  if ('transferToImageBitmap' in c) return c.transferToImageBitmap()
  return createImageBitmap(c)
}

export async function runPixelTask<P>(
  req: PixelRequest<P>,
  decode: ReturnType<typeof pixelDecoder>,
  process: PixelProcess<P>,
): Promise<PixelResponse> {
  const bmp = await decode(req)
  let src: Drawable = bmp
  const frame: Frame = { scale: bmp.width / req.width, ox: 0, oy: 0, fullW: req.width, fullH: req.height, preview: !req.encode }
  const r = req.region
  if (r) {
    const x = Math.round(r.x * req.width), y = Math.round(r.y * req.height)
    const c = newCanvas(r.w * req.width, r.h * req.height)
    context2d(c).drawImage(bmp, -x, -y)
    src = c
    frame.scale = 1
    frame.ox = x
    frame.oy = y
  }
  const out = await process(src, req.params, frame)
  if (req.encode) return { blob: await encodeCanvas(out, req.encode.type, req.encode.quality) }
  return { bitmap: await toBitmap(out) }
}

/** À appeler dans le `worker.ts` d'un outil. */
export function servePixelTasks<P>(process: PixelProcess<P>) {
  const decode = pixelDecoder()
  serveTasks<PixelRequest<P>, PixelResponse>(async req => {
    const res = await runPixelTask(req, decode, process)
    return { res, transfer: res.bitmap ? [res.bitmap] : [] }
  })
}

/**
 * Côté page. `create` doit contenir le `new Worker(new URL('./worker.ts', import.meta.url), …)`
 * écrit dans l'outil, pour que Vite trouve le worker.
 */
export function pixelClient<P>(create: () => Worker, process: PixelProcess<P>) {
  const decode = pixelDecoder()
  return new TaskClient<PixelRequest<P>, PixelResponse>(create, req => runPixelTask(req, decode, process))
}

/* ---------- petits outils pour les calculs ---------- */

/** Pixels RGBA d'une image */
export function readPixels(src: CanvasImageSource & { width: number; height: number }): ImageData {
  const c = newCanvas(src.width, src.height)
  const x = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  x.drawImage(src, 0, 0)
  return x.getImageData(0, 0, c.width, c.height)
}

/** Canvas contenant ces pixels */
export function pixelsToCanvas(img: ImageData): AnyCanvas {
  const c = newCanvas(img.width, img.height)
  context2d(c).putImageData(img, 0, 0)
  return c
}
