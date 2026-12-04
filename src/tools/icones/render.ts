/**
 * Fabrication des icônes (favicon.ico, Apple, Android, PWA), du manifeste et du ZIP.
 * Les images sont petites : tout se fait sur la page, sans worker.
 */
import { zipSync, strToU8 } from 'fflate'
import type { Drawable } from '@/lib/canvas'
import { canvasToBlob, createCanvas } from '@/lib/image'

export type IconesParams = {
  /** Nom de l'appli (manifeste) */
  name: string
  bg: 'transparent' | 'couleur'
  color: string
  /** Marge autour de l'image (% du côté) */
  margin: number
  /** Coins arrondis (% du côté ; 50 = cercle) */
  radius: number
  fit: 'contain' | 'cover'
  /** Retirer les bords transparents de l'image avant de la placer */
  trim: boolean
}

/** normal : favicon et icônes PWA ; apple : opaque, sans arrondi (iOS l'applique) ; maskable : zone de sécurité */
export type IconKind = 'normal' | 'apple' | 'maskable'

export interface IconFile {
  name: string
  size: number
  kind: IconKind
  label: string
}

export const ICONS: IconFile[] = [
  { name: 'favicon-16x16.png', size: 16, kind: 'normal', label: 'Favicon' },
  { name: 'favicon-32x32.png', size: 32, kind: 'normal', label: 'Favicon (écran haute densité)' },
  { name: 'favicon-48x48.png', size: 48, kind: 'normal', label: 'Favicon Windows' },
  { name: 'apple-touch-icon.png', size: 180, kind: 'apple', label: 'iPhone, iPad' },
  { name: 'icon-192.png', size: 192, kind: 'normal', label: 'Android, PWA' },
  { name: 'icon-512.png', size: 512, kind: 'normal', label: 'PWA, écran de démarrage' },
  { name: 'icon-maskable-512.png', size: 512, kind: 'maskable', label: 'Android adaptative (maskable)' },
]
/** Tailles intégrées au favicon.ico */
export const ICO_SIZES = [16, 32, 48]

/** Réduit une image par moitiés successives : net et sans crénelage même de 1000 à 16 px */
function scaled(src: CanvasImageSource & { width: number; height: number }, w: number, h: number): CanvasImageSource {
  let cur: CanvasImageSource & { width: number; height: number } = src
  while (cur.width / 2 >= w * 1.5 && cur.height / 2 >= h * 1.5) {
    const c = createCanvas(cur.width / 2, cur.height / 2)
    const x = c.getContext('2d')!
    x.imageSmoothingQuality = 'high'
    x.drawImage(cur, 0, 0, c.width, c.height)
    cur = c
  }
  return cur
}

function roundRect(x: CanvasRenderingContext2D, S: number, r: number) {
  x.beginPath()
  if (r > 0) x.roundRect(0, 0, S, S, Math.min(r, S / 2))
  else x.rect(0, 0, S, S)
}

export function drawIcon(src: Drawable, S: number, p: IconesParams, kind: IconKind): HTMLCanvasElement {
  const c = createCanvas(S, S)
  const x = c.getContext('2d')!
  x.imageSmoothingQuality = 'high'
  const opaque = kind !== 'normal' || p.bg === 'couleur'
  const fill = p.bg === 'couleur' ? p.color : '#ffffff'
  // Apple et Android (maskable) appliquent leur propre masque : pas d'arrondi
  const r = kind === 'normal' ? (p.radius / 100) * S : 0

  roundRect(x, S, r)
  if (opaque) {
    x.fillStyle = fill
    x.fill()
  }
  x.clip()

  const iw = src.width, ih = src.height
  let dw: number, dh: number
  if (kind === 'maskable' && p.fit === 'contain') {
    // le contenu doit tenir dans le cercle de sécurité (rayon 40 % du côté)
    const box = S * (1 - (2 * p.margin) / 100)
    const k = Math.min(box / iw, box / ih, (0.8 * S) / Math.hypot(iw, ih))
    dw = iw * k
    dh = ih * k
  } else {
    const box = kind === 'maskable' ? S : S * (1 - (2 * p.margin) / 100)
    const k = p.fit === 'cover' ? Math.max(box / iw, box / ih) : Math.min(box / iw, box / ih)
    dw = iw * k
    dh = ih * k
    if (p.fit === 'cover' && kind !== 'maskable') {
      // l'image remplit la zone intérieure, recadrée au centre
      const m = (S - box) / 2
      x.beginPath()
      x.rect(m, m, box, box)
      x.clip()
    }
  }
  x.drawImage(scaled(src, dw, dh), (S - dw) / 2, (S - dh) / 2, dw, dh)
  return c
}

/** L'image sans ses bords transparents (null si rien à retirer) */
export function trimTransparent(src: Drawable): HTMLCanvasElement | null {
  const w = src.width, h = src.height
  const c = createCanvas(w, h)
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(src, 0, 0)
  const d = x.getImageData(0, 0, w, h).data
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) {
    for (let i = 0; i < w; i++) {
      if (d[(y * w + i) * 4 + 3]! > 8) {
        if (i < x0) x0 = i
        if (i > x1) x1 = i
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0 || (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1)) return null
  const out = createCanvas(x1 - x0 + 1, y1 - y0 + 1)
  out.getContext('2d')!.drawImage(c, -x0, -y0)
  return out
}

/** Fichier .ico contenant des PNG (accepté par tous les navigateurs actuels et par Windows Vista et suivants) */
export function buildIco(pngs: { size: number; data: Uint8Array }[]): Blob {
  const head = 6 + 16 * pngs.length
  const total = head + pngs.reduce((n, p) => n + p.data.length, 0)
  const buf = new Uint8Array(total)
  const v = new DataView(buf.buffer)
  v.setUint16(0, 0, true) // réservé
  v.setUint16(2, 1, true) // type : icône
  v.setUint16(4, pngs.length, true)
  let off = head
  pngs.forEach((p, i) => {
    const e = 6 + 16 * i
    v.setUint8(e, p.size >= 256 ? 0 : p.size)
    v.setUint8(e + 1, p.size >= 256 ? 0 : p.size)
    v.setUint8(e + 2, 0) // palette
    v.setUint8(e + 3, 0)
    v.setUint16(e + 4, 1, true) // plans
    v.setUint16(e + 6, 32, true) // bits par pixel
    v.setUint32(e + 8, p.data.length, true)
    v.setUint32(e + 12, off, true)
    buf.set(p.data, off)
    off += p.data.length
  })
  return new Blob([buf], { type: 'image/x-icon' })
}

export function manifest(p: IconesParams): string {
  const color = p.bg === 'couleur' ? p.color : '#ffffff'
  const name = p.name.trim() || 'Mon site'
  return JSON.stringify({
    name,
    short_name: name.length > 12 ? name.slice(0, 12).trim() : name,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    theme_color: color,
    background_color: color,
    display: 'standalone',
  }, null, 2) + '\n'
}

export function htmlSnippet(p: IconesParams): string {
  const color = p.bg === 'couleur' ? p.color : '#ffffff'
  return [
    '<link rel="icon" href="/favicon.ico" sizes="48x48">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
    `<meta name="theme-color" content="${color}">`,
  ].join('\n')
}

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer())

/** Tous les PNG, par nom de fichier */
export async function renderAll(src: Drawable, p: IconesParams): Promise<Map<string, Blob>> {
  const out = new Map<string, Blob>()
  for (const f of ICONS) out.set(f.name, await canvasToBlob(drawIcon(src, f.size, p, f.kind)))
  return out
}

export async function faviconIco(pngs: Map<string, Blob>): Promise<Blob> {
  const list = await Promise.all(ICO_SIZES.map(async s => ({ size: s, data: await bytes(pngs.get(`favicon-${s}x${s}.png`)!) })))
  return buildIco(list)
}

export async function buildZip(src: Drawable, p: IconesParams): Promise<Blob> {
  const pngs = await renderAll(src, p)
  const files: Record<string, Uint8Array> = {}
  files['favicon.ico'] = await bytes(await faviconIco(pngs))
  for (const [name, b] of pngs) if (name !== 'favicon-48x48.png') files[name] = await bytes(b)
  files['site.webmanifest'] = strToU8(manifest(p))
  files['a-copier-dans-head.html'] = strToU8(htmlSnippet(p) + '\n')
  // les PNG sont déjà compressés : on les range sans recompression
  const zipped = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) =>
    [k, [v, { level: k.endsWith('.png') || k.endsWith('.ico') ? 0 : 6 }]])))
  return new Blob([zipped as BlobPart], { type: 'application/zip' })
}
