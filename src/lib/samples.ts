/**
 * Images d'exemple dessinées dans le navigateur (aucun fichier à télécharger),
 * pour le bouton « Essayer avec l'exemple » des outils.
 */
import { canvasToBlob, createCanvas } from './image'

function rand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Un paysage de campagne un peu terne (contraste faible, dominante froide) :
 * de quoi essayer les réglages, les filtres, la netteté ou le vignettage.
 */
export function drawSamplePhoto(): HTMLCanvasElement {
  const W = 1600, H = 1067
  const c = createCanvas(W, H)
  const x = c.getContext('2d')!
  const r = rand(7)

  const sky = x.createLinearGradient(0, 0, 0, H * 0.6)
  sky.addColorStop(0, '#7f9bb4')
  sky.addColorStop(1, '#d9dccf')
  x.fillStyle = sky
  x.fillRect(0, 0, W, H)

  // soleil voilé et nuages
  const sun = x.createRadialGradient(1180, 250, 10, 1180, 250, 260)
  sun.addColorStop(0, 'rgba(250,236,200,.95)')
  sun.addColorStop(0.25, 'rgba(244,226,190,.5)')
  sun.addColorStop(1, 'rgba(244,226,190,0)')
  x.fillStyle = sun
  x.fillRect(0, 0, W, H)
  for (let i = 0; i < 26; i++) {
    const cx = r() * W, cy = 60 + r() * 300, rw = 80 + r() * 160
    x.fillStyle = `rgba(236,236,230,${0.18 + r() * 0.2})`
    x.beginPath()
    x.ellipse(cx, cy, rw, rw * 0.28, 0, 0, Math.PI * 2)
    x.fill()
  }

  // collines
  const hills: [string, number, number][] = [['#8a9a86', 560, 60], ['#6f8a62', 640, 80], ['#5d7a4c', 740, 70]]
  for (const [col, base, amp] of hills) {
    x.fillStyle = col
    x.beginPath()
    x.moveTo(0, H)
    for (let px = 0; px <= W; px += 20) {
      x.lineTo(px, base - Math.sin(px / 260 + base) * amp - Math.sin(px / 90 + base * 2) * amp * 0.25)
    }
    x.lineTo(W, H)
    x.fill()
  }

  // champ au premier plan, avec des herbes (du détail pour la netteté)
  const field = x.createLinearGradient(0, 760, 0, H)
  field.addColorStop(0, '#8c8f55')
  field.addColorStop(1, '#5e6a3a')
  x.fillStyle = field
  x.beginPath()
  x.moveTo(0, H)
  x.lineTo(0, 800)
  x.quadraticCurveTo(W / 2, 740, W, 790)
  x.lineTo(W, H)
  x.fill()
  x.lineWidth = 1.4
  for (let i = 0; i < 2600; i++) {
    const gx = r() * W, gy = 790 + r() * (H - 790), len = 6 + (gy - 780) / 18 * r()
    x.strokeStyle = r() < 0.5 ? 'rgba(60,70,30,.55)' : 'rgba(190,186,120,.5)'
    x.beginPath()
    x.moveTo(gx, gy)
    x.lineTo(gx + (r() - 0.5) * 6, gy - len)
    x.stroke()
  }

  // maison et arbre
  x.fillStyle = '#c9b8a0'
  x.fillRect(360, 640, 150, 100)
  x.fillStyle = '#8f5b48'
  x.beginPath()
  x.moveTo(345, 645)
  x.lineTo(435, 585)
  x.lineTo(525, 645)
  x.fill()
  x.fillStyle = '#4b5662'
  x.fillRect(395, 670, 26, 26)
  x.fillRect(455, 670, 26, 26)
  x.fillStyle = '#5a4433'
  x.fillRect(1000, 560, 22, 200)
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = r() * 95
    x.fillStyle = r() < 0.5 ? '#41603a' : '#557a45'
    x.beginPath()
    x.arc(1011 + Math.cos(a) * d * 1.1, 520 + Math.sin(a) * d * 0.8, 26 + r() * 22, 0, Math.PI * 2)
    x.fill()
  }

  // voile : contraste réduit et dominante froide, à corriger
  x.fillStyle = 'rgba(150,170,190,.22)'
  x.fillRect(0, 0, W, H)
  return c
}

/**
 * Un objet détouré (une tasse fumante) posé dans un coin d'un grand PNG
 * transparent : de quoi essayer le recentrage et les fonds de Marges & fond.
 */
export function drawSampleCutout(): HTMLCanvasElement {
  const W = 1400, H = 1000
  const c = createCanvas(W, H)
  const x = c.getContext('2d')!
  x.translate(170, 260)

  // vapeur
  x.strokeStyle = 'rgba(255,255,255,.85)'
  x.lineWidth = 16
  x.lineCap = 'round'
  for (const dx of [120, 200, 280]) {
    x.beginPath()
    x.moveTo(dx, 150)
    x.bezierCurveTo(dx - 40, 110, dx + 40, 70, dx, 20)
    x.stroke()
  }
  // soucoupe
  x.fillStyle = '#e9e1d4'
  x.beginPath()
  x.ellipse(200, 470, 230, 50, 0, 0, Math.PI * 2)
  x.fill()
  x.fillStyle = '#d4c8b6'
  x.beginPath()
  x.ellipse(200, 462, 150, 28, 0, 0, Math.PI * 2)
  x.fill()
  // anse
  x.strokeStyle = '#c4553a'
  x.lineWidth = 30
  x.beginPath()
  x.arc(360, 300, 60, -Math.PI / 2.2, Math.PI / 2.2)
  x.stroke()
  // tasse
  const body = x.createLinearGradient(40, 0, 360, 0)
  body.addColorStop(0, '#a83f28')
  body.addColorStop(0.45, '#e06a48')
  body.addColorStop(1, '#9b3722')
  x.fillStyle = body
  x.beginPath()
  x.moveTo(40, 180)
  x.lineTo(360, 180)
  x.bezierCurveTo(360, 360, 320, 460, 200, 460)
  x.bezierCurveTo(80, 460, 40, 360, 40, 180)
  x.fill()
  x.fillStyle = '#5a2e1c'
  x.beginPath()
  x.ellipse(200, 182, 160, 30, 0, 0, Math.PI * 2)
  x.fill()
  x.fillStyle = 'rgba(255,255,255,.35)'
  x.beginPath()
  x.ellipse(110, 290, 18, 70, -0.15, 0, Math.PI * 2)
  x.fill()
  return c
}

export async function sampleFile(c: HTMLCanvasElement, name: string, type: 'image/png' | 'image/jpeg' = 'image/png') {
  const blob = await canvasToBlob(c, type, type === 'image/jpeg' ? 0.92 : undefined)
  return new File([blob], name, { type })
}

/**
 * La tasse photographiée sur un fond de studio uni, légèrement dégradé :
 * de quoi essayer la Gomme magique (tolérance, défrangeage).
 */
export function drawSampleStudio(): HTMLCanvasElement {
  const W = 1200, H = 900
  const c = createCanvas(W, H)
  const x = c.getContext('2d')!
  const bg = x.createRadialGradient(W * 0.45, H * 0.4, 50, W * 0.5, H * 0.5, W * 0.75)
  bg.addColorStop(0, '#d0e4ec')
  bg.addColorStop(1, '#b9d4e0')
  x.fillStyle = bg
  x.fillRect(0, 0, W, H)
  // léger bruit de capteur, pour que la tolérance serve à quelque chose
  const d = x.getImageData(0, 0, W, H)
  const r = rand(11)
  for (let i = 0; i < d.data.length; i += 4) {
    const n = (r() - 0.5) * 10
    d.data[i] += n
    d.data[i + 1] += n
    d.data[i + 2] += n
  }
  x.putImageData(d, 0, 0)
  const cup = drawSampleCutout()
  x.drawImage(cup, 120, 260, 600, 540, 300, 190, 600, 540)
  return c
}
