/** Écritures d'une couleur : HEX, RVB, TSL */
export type RGB = [number, number, number]

const h2 = (v: number) => v.toString(16).padStart(2, '0')
export const toHex = ([r, g, b]: RGB) => `#${h2(r)}${h2(g)}${h2(b)}`
export const toRgb = ([r, g, b]: RGB) => `rgb(${r}, ${g}, ${b})`

export function toHsl([r, g, b]: RGB) {
  const R = r / 255, G = g / 255, B = b / 255
  const max = Math.max(R, G, B), min = Math.min(R, G, B), L = (max + min) / 2
  let H = 0, S = 0
  if (max !== min) {
    const dd = max - min
    S = L > 0.5 ? dd / (2 - max - min) : dd / (max + min)
    H = max === R ? (G - B) / dd + (G < B ? 6 : 0) : max === G ? (B - R) / dd + 2 : (R - G) / dd + 4
    H *= 60
  }
  return `hsl(${Math.round(H)}, ${Math.round(S * 100)}%, ${Math.round(L * 100)}%)`
}

/** Texte lisible (noir ou blanc) sur cette couleur */
export const readableOn = ([r, g, b]: RGB) => (0.2126 * r + 0.7152 * g + 0.0722 * b > 140 ? '#111' : '#fff')
