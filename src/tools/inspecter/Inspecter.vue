<script setup lang="ts">
import { Copy, Sparkles, Trash2, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import ToolLayout from '@/components/tool/ToolLayout.vue'
import ToolSection from '@/components/tool/ToolSection.vue'
import ToolStage from '@/components/tool/ToolStage.vue'
import { useToolSettings } from '@/composables/useToolSettings'
import { createCanvas, formatBytes, formatType } from '@/lib/image'
import { drawSamplePhoto, sampleFile } from '@/lib/samples'
import { TaskClient } from '@/lib/task-worker'
import { useImageStore } from '@/stores/image'
import tool from './tool'
import { computeStats, type Stats, type StatsRequest } from './stats'
import { readableOn, toHex, toHsl, toRgb, type RGB } from './color'
import './inspecter.css'

const store = useImageStore()

const settings = useToolSettings('inspecter', {
  channel: 'rvb' as 'rvb' | 'l',
  /** Couleurs relevées d'un clic (les plus récentes d'abord) */
  picked: [] as RGB[],
})

/* ---------- statistiques (worker) ---------- */
const client = new TaskClient<StatsRequest, Stats>(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'inspecter' }),
  computeStats,
)
const stats = shallowRef<Stats | null>(null)
const statsBusy = ref(false)

/* ---------- aperçu et pixels pour la pipette ---------- */
/** Au-delà, la pipette lit une version réduite (valeurs approchées) */
const PICK_MAX_PIXELS = 16_000_000
const view = ref<HTMLCanvasElement | null>(null)
const preview = shallowRef<ImageBitmap | null>(null)
/** Canvas hors écran où la pipette lit les pixels */
let pixels: CanvasRenderingContext2D | null = null
const pickScale = ref(1)

let token = 0
watch(() => store.current?.id, async () => {
  const s = store.current, t = ++token
  preview.value?.close()
  preview.value = null
  stats.value = null
  pixels = null
  if (!s) return
  statsBusy.value = true
  client.latest('stats', { blob: s.blob, width: s.width, height: s.height })
    .then(r => { if (t === token && r) stats.value = r })
    .catch(() => { if (t === token) toast.error("Impossible d'analyser cette image.") })
    .finally(() => { if (t === token) statsBusy.value = false })
  try {
    const kp = Math.min(1, 1400 / Math.max(s.width, s.height))
    const kf = Math.min(1, Math.sqrt(PICK_MAX_PIXELS / (s.width * s.height)))
    const [pv, full] = await Promise.all([
      createImageBitmap(s.blob, { resizeWidth: Math.round(s.width * kp), resizeHeight: Math.round(s.height * kp), resizeQuality: 'high' }),
      kf < 1
        ? createImageBitmap(s.blob, { resizeWidth: Math.round(s.width * kf), resizeHeight: Math.round(s.height * kf), resizeQuality: 'high' })
        : createImageBitmap(s.blob),
    ])
    if (t !== token) { pv.close(); full.close(); return }
    const c = createCanvas(full.width, full.height)
    const x = c.getContext('2d', { willReadFrequently: true })!
    x.drawImage(full, 0, 0)
    full.close()
    pixels = x
    pickScale.value = kf
    preview.value = pv
  } catch {
    toast.error('Impossible de lire cette image.')
  }
}, { immediate: true })

watch([view, preview], () => {
  const cv = view.value, b = preview.value
  if (!cv || !b) return
  cv.width = b.width
  cv.height = b.height
  const x = cv.getContext('2d')!
  x.clearRect(0, 0, cv.width, cv.height)
  x.drawImage(b, 0, 0)
}, { flush: 'post' })

onBeforeUnmount(() => {
  token++
  client.dispose()
  preview.value?.close()
  pixels = null
})

/* ---------- pipette ---------- */
const LOUPE = 11 // pixels lus autour du curseur
const loupe = ref<HTMLCanvasElement | null>(null)
const hover = shallowRef<{ px: number; py: number; ix: number; iy: number; color: RGB; alpha: number } | null>(null)

function readAt(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  const box = el.getBoundingClientRect()
  const s = store.current
  if (!pixels || !s) return null
  const u = (e.clientX - box.left) / box.width, v = (e.clientY - box.top) / box.height
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return null
  const W = pixels.canvas.width, H = pixels.canvas.height
  const x = Math.min(W - 1, Math.floor(u * W)), y = Math.min(H - 1, Math.floor(v * H))
  const h = LOUPE >> 1
  const d = pixels.getImageData(x - h, y - h, LOUPE, LOUPE)
  const o = (h * LOUPE + h) * 4
  return {
    data: d,
    hit: {
      px: e.clientX - box.left, py: e.clientY - box.top,
      ix: Math.min(s.width - 1, Math.floor(u * s.width)), iy: Math.min(s.height - 1, Math.floor(v * s.height)),
      color: [d.data[o]!, d.data[o + 1]!, d.data[o + 2]!] as RGB, alpha: d.data[o + 3]!,
    },
  }
}

function onMove(e: PointerEvent) {
  const r = readAt(e)
  hover.value = r?.hit ?? null
  const lc = loupe.value
  if (!r || !lc) return
  // loupe : les pixels autour du curseur, agrandis sans lissage, sur damier pour la transparence
  const x = lc.getContext('2d')!
  const tmp = createCanvas(LOUPE, LOUPE)
  tmp.getContext('2d')!.putImageData(r.data, 0, 0)
  x.imageSmoothingEnabled = false
  x.clearRect(0, 0, lc.width, lc.height)
  x.drawImage(tmp, 0, 0, lc.width, lc.height)
  const cell = lc.width / LOUPE, c = (LOUPE >> 1) * cell
  x.strokeStyle = readableOn(r.hit.color)
  x.lineWidth = 2
  x.strokeRect(c + 1, c + 1, cell - 2, cell - 2)
}
function onLeave() {
  hover.value = null
}
function onPick(e: PointerEvent) {
  if (e.button !== 0) return
  if (e.pointerType !== 'mouse') onMove(e)
  const r = readAt(e)
  if (!r) return
  const c = r.hit.color
  const hex = toHex(c)
  settings.value.picked = [c, ...settings.value.picked.filter(p => toHex(p) !== hex)].slice(0, 12)
  void copy(hex)
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(`Copié : ${text}`)
  } catch {
    toast.error('Copie impossible dans ce navigateur.')
  }
}
const removePicked = (i: number) => { settings.value.picked = settings.value.picked.filter((_, k) => k !== i) }

/** La loupe suit le curseur, de l'autre côté quand elle sortirait du cadre */
const loupeStyle = computed(() => {
  const h = hover.value, cv = view.value
  if (!h || !cv) return {}
  const w = cv.clientWidth
  const left = h.px + 150 > w ? h.px - 136 : h.px + 22
  const top = Math.max(0, h.py - 140)
  return { left: `${left}px`, top: `${top}px` }
})

/* ---------- informations ---------- */
function gcd(a: number, b: number): number { return b ? gcd(b, a % b) : a }
const info = computed(() => {
  const s = store.current
  if (!s) return []
  const g = gcd(s.width, s.height)
  const rw = s.width / g, rh = s.height / g
  const ratio = rw <= 50 && rh <= 50 ? `${rw}:${rh}` : `≈ ${(s.width / s.height).toFixed(2).replace('.', ',')}:1`
  const mp = (s.width * s.height) / 1e6
  const rows: [string, string][] = [
    ['Dimensions', `${s.width} × ${s.height} px`],
    ['Proportions', `${ratio}${s.width === s.height ? ' (carré)' : s.width > s.height ? ' (paysage)' : ' (portrait)'}`],
    ['Définition', `${mp.toFixed(mp < 10 ? 2 : 1).replace('.', ',')} Mpx`],
    ['Format', formatType(s.blob.type)],
    ['Poids', formatBytes(s.blob.size)],
    ['À 300 dpi', `${((s.width / 300) * 2.54).toFixed(1).replace('.', ',')} × ${((s.height / 300) * 2.54).toFixed(1).replace('.', ',')} cm`],
  ]
  const st = stats.value
  if (st) {
    const pct = (n: number) => {
      const v = (100 * n) / st.pixels
      return v > 0 && v < 0.1 ? '< 0,1 %' : `${v.toFixed(1).replace('.', ',')} %`
    }
    rows.push(['Transparence', st.translucent ? `${pct(st.translucent)} des pixels (dont ${pct(st.transparent)} invisibles)` : 'Aucune'])
    rows.push(['Couleurs distinctes', st.colors.toLocaleString('fr-FR')])
  }
  return rows
})

/* ---------- histogramme ---------- */
function areaPath(h: number[], max: number) {
  let d = 'M0 100'
  for (let i = 0; i < 256; i++) d += ` L${i} ${(100 - Math.min(1, h[i]! / max) * 100).toFixed(2)}`
  return `${d} L255 100 Z`
}
const histo = computed(() => {
  const st = stats.value
  if (!st) return null
  const chans = settings.value.channel === 'l'
    ? [{ h: st.l, color: 'currentColor', name: 'Luminance' }]
    : [{ h: st.r, color: '#ef4444', name: 'Rouge' }, { h: st.g, color: '#22c55e', name: 'Vert' }, { h: st.b, color: '#3b82f6', name: 'Bleu' }]
  // échelle : on écrête les 2 % de cases les plus hautes, pour que quelques pics
  // (fond uni, aplats) n'écrasent pas le reste de la courbe
  const peaks = chans.flatMap(c => [...c.h]).sort((a, b) => b - a)
  const max = Math.max(1, peaks[Math.floor(peaks.length * 0.02)] ?? 1)
  const total = st.l.reduce((a, b) => a + b, 0) || 1
  const sum = (from: number, to: number) => st.l.slice(from, to + 1).reduce((a, b) => a + b, 0)
  let acc = 0, median = 0
  for (let i = 0; i < 256; i++) { acc += st.l[i]!; if (acc >= total / 2) { median = i; break } }
  return {
    paths: chans.map(c => ({ d: areaPath(c.h, max), color: c.color, name: c.name })),
    median,
    dark: (100 * sum(0, 4)) / total,
    light: (100 * sum(251, 255)) / total,
  }
})
const pct1 = (v: number) => `${v.toFixed(1).replace('.', ',')} %`

async function useSample() {
  await store.importFile(await sampleFile(drawSamplePhoto(), 'exemple-campagne.jpg', 'image/jpeg'))
}

const infoSummary = computed(() => (store.current ? `${store.current.width} × ${store.current.height}` : ''))
const pickedSummary = computed(() => {
  const n = settings.value.picked.length
  return n ? `${n} couleur${n > 1 ? 's' : ''}` : 'Aucune'
})
</script>

<template>
  <ToolLayout :tool="tool" :open-sections="['infos', 'histogramme', 'couleurs']">
    <template #controls>
      <ToolSection value="infos" title="Informations" :summary="infoSummary">
        <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
          <template v-for="[k, v] in info" :key="k">
            <dt class="text-muted-foreground">{{ k }}</dt>
            <dd class="m-0 font-mono text-xs text-right self-center tabular-nums">{{ v }}</dd>
          </template>
        </dl>
        <p v-if="statsBusy" class="m-0 text-xs text-muted-foreground" role="status">Analyse de l'image…</p>
        <p v-else-if="stats?.sampled" class="m-0 text-xs text-muted-foreground">
          Image très grande : histogramme et couleurs calculés sur une version réduite.
        </p>
        <div v-if="stats" class="flex items-center gap-2.5 text-[13px]">
          <span class="size-7 rounded-md border shrink-0" :style="{ background: toHex(stats.mean) }" />
          <span class="text-muted-foreground flex-1">Couleur moyenne</span>
          <button type="button" class="font-mono text-xs hover:underline" @click="copy(toHex(stats.mean))">{{ toHex(stats.mean) }}</button>
        </div>
      </ToolSection>

      <ToolSection value="histogramme" title="Histogramme" :summary="histo ? `médiane ${histo.median}` : ''">
        <ToggleGroup
          :model-value="settings.channel"
          type="single"
          variant="outline"
          class="w-full"
          aria-label="Canaux affichés"
          @update:model-value="v => { if (v) settings.channel = v as 'rvb' | 'l' }"
        >
          <ToggleGroupItem value="rvb" class="flex-1">Rouge, vert, bleu</ToggleGroupItem>
          <ToggleGroupItem value="l" class="flex-1">Luminance</ToggleGroupItem>
        </ToggleGroup>
        <div class="rounded-md border bg-background p-2 text-foreground/70">
          <svg v-if="histo" viewBox="0 0 255 100" preserveAspectRatio="none" class="block w-full h-28" role="img" :aria-label="`Histogramme : ${histo.paths.map(p => p.name).join(', ')}`">
            <path v-for="p in histo.paths" :key="p.name" :d="p.d" :fill="p.color" :fill-opacity="histo.paths.length > 1 ? 0.45 : 0.6" />
          </svg>
          <div v-else class="h-28 grid place-items-center text-xs text-muted-foreground">…</div>
          <div class="h-1.5 mt-1 rounded-full bg-[linear-gradient(90deg,#000,#fff)] border" />
        </div>
        <div v-if="histo" class="grid grid-cols-2 gap-2 text-xs">
          <div class="rounded-md bg-secondary/60 px-2.5 py-1.5">
            <div class="text-muted-foreground">Noirs bouchés</div>
            <div class="font-mono" :class="histo.dark > 2 && 'text-primary font-medium'">{{ pct1(histo.dark) }}</div>
          </div>
          <div class="rounded-md bg-secondary/60 px-2.5 py-1.5">
            <div class="text-muted-foreground">Blancs brûlés</div>
            <div class="font-mono" :class="histo.light > 2 && 'text-primary font-medium'">{{ pct1(histo.light) }}</div>
          </div>
        </div>
      </ToolSection>

      <ToolSection value="couleurs" title="Couleurs relevées" :summary="pickedSummary">
        <p v-if="!settings.picked.length" class="m-0 text-xs text-muted-foreground">
          Survolez l'aperçu pour lire une couleur avec la loupe, cliquez pour la relever et copier son code.
        </p>
        <ul v-else class="m-0 p-0 list-none flex flex-col gap-1.5">
          <li v-for="(c, i) in settings.picked" :key="toHex(c)" class="flex items-center gap-2">
            <span class="size-8 rounded-md border shrink-0" :style="{ background: toHex(c) }" />
            <div class="flex flex-wrap gap-x-2 gap-y-0.5 flex-1 min-w-0 font-mono text-[11px]">
              <button type="button" class="hover:underline font-medium text-xs" title="Copier" @click="copy(toHex(c))">{{ toHex(c) }}</button>
              <button type="button" class="hover:underline text-muted-foreground" title="Copier" @click="copy(toRgb(c))">{{ toRgb(c) }}</button>
              <button type="button" class="hover:underline text-muted-foreground" title="Copier" @click="copy(toHsl(c))">{{ toHsl(c) }}</button>
            </div>
            <Button variant="ghost" size="icon" class="size-7" :aria-label="`Retirer ${toHex(c)}`" @click="removePicked(i)"><X /></Button>
          </li>
        </ul>
        <div v-if="settings.picked.length" class="flex gap-2">
          <Button variant="outline" size="sm" class="flex-1" @click="copy(settings.picked.map(toHex).join('\n'))"><Copy /> Tout copier</Button>
          <Button variant="outline" size="sm" @click="settings.picked = []"><Trash2 /> Vider</Button>
        </div>
      </ToolSection>
    </template>

    <template #stage>
      <ToolStage class="inspecter-table p-6 sm:p-8" :busy="!preview">
        <div class="relative max-w-full">
          <canvas
            ref="view"
            width="10"
            height="10"
            aria-label="Image inspectée"
            class="block max-w-full max-h-[70vh] w-auto h-auto shadow-[0_8px_24px_rgba(0,0,0,.25)] stage-checker"
          />
          <div
            v-if="preview"
            class="absolute inset-0 cursor-crosshair touch-none"
            role="button"
            aria-label="Cliquer pour relever la couleur de ce point"
            @pointermove="onMove"
            @pointerleave="onLeave"
            @pointerdown="onPick"
          />
          <div
            v-show="hover"
            class="absolute pointer-events-none z-10 flex flex-col items-center gap-1 rounded-lg bg-card border shadow-lg p-1.5"
            :style="loupeStyle"
          >
            <canvas ref="loupe" width="110" height="110" class="size-[110px] rounded stage-checker [image-rendering:pixelated]" />
            <template v-if="hover">
              <span class="font-mono text-xs font-medium">{{ toHex(hover.color) }}</span>
              <span class="font-mono text-[10px] text-muted-foreground">
                x {{ hover.ix }} · y {{ hover.iy }}<template v-if="hover.alpha < 255"> · α {{ Math.round(hover.alpha / 2.55) }} %</template>
              </span>
            </template>
          </div>
        </div>
        <template #status>
          <span v-if="hover">{{ toRgb(hover.color) }} · {{ toHsl(hover.color) }}</span>
          <span v-else>Survolez l'image pour lire les couleurs</span>
          <span v-if="pickScale < 1">valeurs approchées (image très grande)</span>
        </template>
      </ToolStage>
    </template>

    <template #empty>
      <Button variant="outline" @click="useSample"><Sparkles /> Essayer avec l'exemple</Button>
    </template>
  </ToolLayout>
</template>
