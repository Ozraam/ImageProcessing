/**
 * Dessin du texte, du filigrane et du logo sur l'image.
 * Toutes les tailles et positions sont relatives à l'image : l'aperçu réduit et
 * l'export pleine taille donnent le même résultat. Le texte se dessine sur la page
 * (les polices du document n'existent pas dans un worker) ; c'est un calcul léger.
 */
import type { AnyContext, Drawable } from '@/lib/canvas'

export const FONTS = [
  { id: 'bricolage', label: 'Bricolage (titres)', family: 'Bricolage Grotesque Variable', weights: [500, 800] },
  { id: 'plex', label: 'Plex Sans', family: 'IBM Plex Sans', weights: [400, 700] },
  { id: 'mono', label: 'Plex Mono', family: 'IBM Plex Mono', weights: [400, 700] },
  { id: 'playfair', label: 'Playfair (serif)', family: 'Playfair Display', weights: [400, 700] },
  { id: 'caveat', label: 'Caveat (manuscrite)', family: 'Caveat', weights: [400, 700] },
  { id: 'anton', label: 'Anton (affiche)', family: 'Anton', weights: [400, 400] },
] as const
export type FontId = (typeof FONTS)[number]['id']

export type Corner = 'hg' | 'hd' | 'bg' | 'bd' | 'centre'

export type TexteParams = {
  mode: 'texte' | 'filigrane'
  text: string
  font: FontId
  bold: boolean
  /** Taille du texte en % du petit côté de l'image */
  size: number
  color: string
  /** 0–100 */
  opacity: number
  /** degrés */
  rotation: number
  align: 'left' | 'center' | 'right'
  /** Centre du texte (0–1) */
  x: number
  y: number
  /** Contour : épaisseur (0–100, relative à la taille du texte) et couleur */
  stroke: number
  strokeColor: string
  /** Ombre portée (0–100) */
  shadow: number
  /** Filigrane : espacement (0–100) et angle (degrés) */
  spacing: number
  angle: number
  /** Logo : image de la session ('' = aucun), coin, largeur et marge (% de l'image), opacité */
  logoId: string
  logoCorner: Corner
  logoSize: number
  logoMargin: number
  logoOpacity: number
}

export const fontOf = (id: FontId) => FONTS.find(f => f.id === id) ?? FONTS[0]

export function fontCss(p: TexteParams, px: number) {
  const f = fontOf(p.font)
  return `${p.bold ? f.weights[1] : f.weights[0]} ${px}px "${f.family}"`
}

/** Attend que la police du texte soit chargée (sinon le premier rendu utilise une police de secours) */
export async function ensureFont(p: TexteParams) {
  if (typeof document === 'undefined' || !document.fonts) return
  try {
    await document.fonts.load(fontCss(p, 48), p.text || 'A')
  } catch {
    /* police de secours */
  }
}

const lines = (text: string) => (text.trim() ? text.replace(/\r/g, '').split('\n') : [])

/** Dessine le résultat complet dans `ctx` (taille W × H) */
export function drawTexte(ctx: AnyContext, W: number, H: number, src: Drawable, logo: Drawable | null, p: TexteParams) {
  ctx.clearRect(0, 0, W, H)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, W, H)
  const ls = lines(p.text)
  if (ls.length) {
    if (p.mode === 'filigrane') drawWatermark(ctx, W, H, ls, p)
    else drawTitle(ctx, W, H, ls, p)
  }
  if (logo) drawLogo(ctx, W, H, logo, p)
}

function textStyle(ctx: AnyContext, px: number, p: TexteParams) {
  ctx.font = fontCss(p, px)
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  ctx.fillStyle = p.color
  ctx.strokeStyle = p.strokeColor
  ctx.lineWidth = (p.stroke / 100) * px * 0.35
}

function setShadow(ctx: AnyContext, px: number, p: TexteParams, on: boolean) {
  if (!on || p.shadow <= 0) {
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetX = ctx.shadowOffsetY = 0
    return
  }
  const k = p.shadow / 100
  ctx.shadowColor = `rgba(0,0,0,${0.25 + 0.45 * k})`
  ctx.shadowBlur = px * 0.25 * k
  ctx.shadowOffsetX = px * 0.03 * k
  ctx.shadowOffsetY = px * 0.07 * k
}

/** Un bloc de lignes centré sur (0, 0), avec contour puis remplissage */
function drawBlock(ctx: AnyContext, ls: string[], px: number, p: TexteParams, align: CanvasTextAlign) {
  const lh = px * 1.18
  const widths = ls.map(l => ctx.measureText(l).width)
  const bw = Math.max(...widths)
  const x = align === 'left' ? -bw / 2 : align === 'right' ? bw / 2 : 0
  ctx.textAlign = align
  const y0 = -((ls.length - 1) * lh) / 2
  const hasStroke = p.stroke > 0
  if (hasStroke) {
    setShadow(ctx, px, p, true)
    ls.forEach((l, i) => ctx.strokeText(l, x, y0 + i * lh))
  }
  setShadow(ctx, px, p, !hasStroke)
  ls.forEach((l, i) => ctx.fillText(l, x, y0 + i * lh))
  setShadow(ctx, px, p, false)
}

function drawTitle(ctx: AnyContext, W: number, H: number, ls: string[], p: TexteParams) {
  const px = Math.max(1, (p.size / 100) * Math.min(W, H))
  ctx.save()
  ctx.globalAlpha = p.opacity / 100
  ctx.translate(p.x * W, p.y * H)
  ctx.rotate((p.rotation * Math.PI) / 180)
  textStyle(ctx, px, p)
  drawBlock(ctx, ls, px, p, p.align)
  ctx.restore()
}

function drawWatermark(ctx: AnyContext, W: number, H: number, ls: string[], p: TexteParams) {
  const px = Math.max(1, (p.size / 100) * Math.min(W, H))
  ctx.save()
  ctx.globalAlpha = p.opacity / 100
  textStyle(ctx, px, p)
  const bw = Math.max(...ls.map(l => ctx.measureText(l).width))
  const bh = ls.length * px * 1.18
  const gap = px * (0.4 + (p.spacing / 100) * 4)
  const sx = bw + gap, sy = bh + gap
  ctx.translate(W / 2, H / 2)
  ctx.rotate((p.angle * Math.PI) / 180)
  const D = Math.hypot(W, H) / 2
  const nx = Math.ceil(D / sx) + 1, ny = Math.ceil(D / sy) + 1
  for (let j = -ny; j <= ny; j++) {
    const off = (j & 1) * sx * 0.5 // une rangée sur deux décalée d'une demi-case
    for (let i = -nx; i <= nx; i++) {
      ctx.save()
      ctx.translate(i * sx + off, j * sy)
      drawBlock(ctx, ls, px, p, 'center')
      ctx.restore()
    }
  }
  ctx.restore()
}

/** Rectangle du logo dans l'image (pixels) */
export function logoRect(W: number, H: number, lw: number, lh: number, p: TexteParams) {
  const w = Math.max(1, (p.logoSize / 100) * W)
  const h = (w * lh) / Math.max(1, lw)
  const m = (p.logoMargin / 100) * Math.min(W, H)
  const x = p.logoCorner === 'centre' ? (W - w) / 2 : p.logoCorner.endsWith('g') ? m : W - w - m
  const y = p.logoCorner === 'centre' ? (H - h) / 2 : p.logoCorner.startsWith('h') ? m : H - h - m
  return { x, y, w, h }
}

function drawLogo(ctx: AnyContext, W: number, H: number, logo: Drawable, p: TexteParams) {
  const r = logoRect(W, H, logo.width, logo.height, p)
  ctx.save()
  ctx.globalAlpha = p.logoOpacity / 100
  ctx.drawImage(logo, r.x, r.y, r.w, r.h)
  ctx.restore()
}
