<script setup lang="ts">
import { Sparkles, Undo2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import ToolLayout from '@/components/tool/ToolLayout.vue'
import ToolSection from '@/components/tool/ToolSection.vue'
import ToolSlider from '@/components/tool/ToolSlider.vue'
import ToolExport from '@/components/tool/ToolExport.vue'
import PixelStage from '@/components/tool/PixelStage.vue'
import { useToolSettings } from '@/composables/useToolSettings'
import { usePixelPreview } from '@/composables/usePixelPreview'
import { baseName, keepFormat } from '@/lib/image'
import { pixelClient, type Region } from '@/lib/pixel-task'
import { clamp } from '@/lib/pixels'
import { drawSamplePhoto, sampleFile } from '@/lib/samples'
import { useImageStore } from '@/stores/image'
import tool from './tool'
import { blurSigma, processNettete, zoneGeometry, type BlurMode, type NetteteParams } from './render'
import './nettete.css'

const store = useImageStore()

const DEFAULTS: NetteteParams = {
  sharpen: 0, radius: 1.2, threshold: 3,
  blur: 'aucun', blurAmount: 40,
  cx: 0.5, cy: 0.5, size: 45, feather: 40, angle: 0,
}
const settings = useToolSettings('nettete', { ...DEFAULTS })
/** Loupe à 100 % : centre de la zone montrée (0–1) */
const view = useToolSettings('nettete:loupe', { on: false, x: 0.5, y: 0.5 })

/** Taille de la zone montrée par la loupe, en pixels de l'image */
const LOUPE_W = 900, LOUPE_H = 600

const W = computed(() => store.current?.width ?? 1)
const H = computed(() => store.current?.height ?? 1)

/** Zone de la loupe, en pixels de l'image */
const loupePx = computed(() => {
  const w = Math.min(W.value, LOUPE_W), h = Math.min(H.value, LOUPE_H)
  const x = Math.round(clamp(view.value.x * W.value - w / 2, 0, W.value - w))
  const y = Math.round(clamp(view.value.y * H.value - h / 2, 0, H.value - h))
  return { x, y, w, h }
})
const region = computed<Region | null>(() => {
  if (!view.value.on) return null
  const r = loupePx.value
  return { x: r.x / W.value, y: r.y / H.value, w: r.w / W.value, h: r.h / H.value }
})

const client = pixelClient<NetteteParams>(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'nettete' }),
  processNettete,
)
const { result, original, busy, renderFull } = usePixelPreview({
  client,
  params: () => settings.value,
  region: () => region.value,
})

/* ---------- original de la zone agrandie (pour « avant ») ---------- */
const loupeOriginal = shallowRef<ImageBitmap | null>(null)
let cropToken = 0
watch([() => view.value.on, loupePx, () => store.current?.id], async () => {
  const s = store.current, token = ++cropToken
  if (!s || !view.value.on) { loupeOriginal.value?.close(); loupeOriginal.value = null; return }
  const r = loupePx.value
  try {
    const bmp = await createImageBitmap(s.blob, r.x, r.y, r.w, r.h)
    if (token !== cropToken) { bmp.close(); return }
    loupeOriginal.value?.close()
    loupeOriginal.value = bmp
  } catch { /* l'aperçu reste sans « avant » */ }
}, { immediate: true })
onBeforeUnmount(() => { cropToken++; loupeOriginal.value?.close() })

/* ---------- interactions sur l'aperçu ---------- */
const overlay = ref<SVGSVGElement | null>(null)
let drag: { kind: 'zone' | 'loupe' | 'pan'; id: number; px: number; py: number; sx: number; sy: number } | null = null
const dragging = ref(false)

function pos(e: PointerEvent): [number, number] {
  const r = overlay.value!.getBoundingClientRect()
  return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]
}

function onDown(e: PointerEvent, kind: 'zone' | 'loupe' | 'pan') {
  if (e.button !== 0 || !overlay.value) return
  e.preventDefault()
  e.stopPropagation()
  overlay.value.setPointerCapture(e.pointerId)
  const [px, py] = pos(e)
  const sx = kind === 'zone' ? settings.value.cx : view.value.x
  const sy = kind === 'zone' ? settings.value.cy : view.value.y
  drag = { kind, id: e.pointerId, px, py, sx, sy }
  dragging.value = true
}

function onMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const [px, py] = pos(e)
  const dx = px - drag.px, dy = py - drag.py
  if (drag.kind === 'zone') {
    settings.value.cx = clamp(drag.sx + dx)
    settings.value.cy = clamp(drag.sy + dy)
  } else if (drag.kind === 'loupe') {
    view.value.x = clamp(drag.sx + dx)
    view.value.y = clamp(drag.sy + dy)
  } else {
    // en loupe, l'image suit le pointeur : on déplace la zone dans l'autre sens
    const r = loupePx.value
    view.value.x = clamp(drag.sx - dx * r.w / W.value)
    view.value.y = clamp(drag.sy - dy * r.h / H.value)
  }
}

function onUp(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  drag = null
  dragging.value = false
}

function onKey(e: KeyboardEvent) {
  const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  const v = d[e.key]
  if (!v) return
  e.preventDefault()
  const step = e.shiftKey ? 0.05 : 0.01
  settings.value.cx = clamp(settings.value.cx + v[0] * step)
  settings.value.cy = clamp(settings.value.cy + v[1] * step)
}

/** Dessin de la zone nette, en pixels de la zone affichée */
const zone = computed(() => {
  const z = zoneGeometry(settings.value, W.value, H.value)
  const o = view.value.on ? loupePx.value : { x: 0, y: 0 }
  return { ...z, x: z.x - o.x, y: z.y - o.y, deg: settings.value.angle, len: 2 * Math.hypot(W.value, H.value) }
})
const shownSize = computed(() => (view.value.on ? [loupePx.value.w, loupePx.value.h] : [W.value, H.value]))
const isZone = computed(() => settings.value.blur === 'cercle' || settings.value.blur === 'bande')

/* ---------- actions ---------- */
function setBlur(v: unknown) {
  if (v) settings.value.blur = v as BlurMode
}
const resetAll = () => { settings.value = { ...DEFAULTS } }
const pristine = computed(() => settings.value.sharpen === 0 && (settings.value.blur === 'aucun' || settings.value.blurAmount === 0))

async function useSample() {
  await store.importFile(await sampleFile(drawSamplePhoto(), 'exemple-campagne.jpg', 'image/jpeg'))
  settings.value.blur = 'cercle'
  settings.value.cx = 0.63
  settings.value.cy = 0.52
  settings.value.size = 35
}

/* ---------- export ---------- */
const format = computed(() => keepFormat(store.current?.blob.type))
const filename = computed(() => `${baseName(store.current?.name ?? 'image')}-nettete.${format.value.ext}`)
const renderFinal = () => renderFull(format.value.type, format.value.quality)

/* ---------- formats et résumés ---------- */
const pct = (v: number) => `${v} %`
const px = (v: number) => `${v.toFixed(1).replace('.', ',')} px`
const deg = (v: number) => `${v}°`
const blurPx = (v: number) => `${Math.round(blurSigma(v, W.value, H.value))} px`
const sharpenSummary = computed(() => (settings.value.sharpen ? `${settings.value.sharpen} %` : 'Aucune'))
const blurLabels: Record<BlurMode, string> = { aucun: 'Aucun', global: 'Toute l’image', cercle: 'Autour d’un cercle', bande: 'Autour d’une bande' }
</script>

<template>
  <ToolLayout :tool="tool" :open-sections="['accentuation', 'flou']">
    <template #controls>
      <ToolSection value="accentuation" title="Accentuation" :summary="sharpenSummary">
        <ToolSlider v-model="settings.sharpen" label="Force" :min="0" :max="300" :step="5" :format="pct" />
        <ToolSlider v-model="settings.radius" label="Rayon" :min="0.3" :max="8" :step="0.1" :format="px" />
        <ToolSlider v-model="settings.threshold" label="Seuil" :min="0" :max="40" />
        <p class="m-0 text-xs text-muted-foreground">
          Un petit rayon fait ressortir les détails fins ; le seuil épargne les zones unies (ciel, peau).
          Activez la loupe à 100 % sous l'aperçu pour juger le résultat.
        </p>
      </ToolSection>

      <ToolSection value="flou" title="Flou" :summary="blurLabels[settings.blur]">
        <ToggleGroup
          :model-value="settings.blur"
          type="single"
          variant="outline"
          class="w-full flex-wrap"
          aria-label="Type de flou"
          @update:model-value="setBlur"
        >
          <ToggleGroupItem value="aucun" class="flex-1">Aucun</ToggleGroupItem>
          <ToggleGroupItem value="global" class="flex-1">Global</ToggleGroupItem>
          <ToggleGroupItem value="cercle" class="flex-1">Cercle</ToggleGroupItem>
          <ToggleGroupItem value="bande" class="flex-1">Bande</ToggleGroupItem>
        </ToggleGroup>
        <template v-if="settings.blur !== 'aucun'">
          <ToolSlider v-model="settings.blurAmount" label="Force du flou" :min="1" :max="100" :format="blurPx" />
          <template v-if="isZone">
            <ToolSlider v-model="settings.size" label="Zone nette" :min="2" :max="150" :format="pct" />
            <ToolSlider v-model="settings.feather" label="Transition" :min="0" :max="100" :format="pct" />
            <ToolSlider v-if="settings.blur === 'bande'" v-model="settings.angle" label="Inclinaison" :min="-90" :max="90" :format="deg" />
            <p class="m-0 text-xs text-muted-foreground">
              Faites glisser le point central sur l'aperçu pour placer la zone nette sur le sujet.
            </p>
          </template>
        </template>
      </ToolSection>
    </template>

    <template #export>
      <Button variant="ghost" class="w-full" :disabled="pristine" @click="resetAll">
        <Undo2 /> Tout réinitialiser
      </Button>
      <ToolExport
        :tool="tool"
        :filename="filename"
        :render="renderFinal"
        :disabled="!original || pristine"
        :download-label="`Télécharger le ${format.label}`"
      />
    </template>

    <template #stage>
      <PixelStage
        class="nettete-mire p-6 sm:p-8"
        :result="result"
        :original="view.on ? loupeOriginal : original"
        :busy="busy"
      >
        <template #overlay>
          <svg
            ref="overlay"
            class="absolute inset-0 size-full touch-none select-none overflow-visible"
            :class="view.on && (dragging ? 'cursor-grabbing' : 'cursor-grab')"
            :viewBox="`0 0 ${shownSize[0]} ${shownSize[1]}`"
            preserveAspectRatio="none"
            @pointerdown="view.on && onDown($event, 'pan')"
            @pointermove="onMove"
            @pointerup="onUp"
            @pointercancel="onUp"
          >
            <!-- zone de la loupe, déplaçable -->
            <rect
              v-if="!view.on && settings.sharpen > 0"
              :x="loupePx.x"
              :y="loupePx.y"
              :width="loupePx.w"
              :height="loupePx.h"
              fill="rgba(255,255,255,.06)"
              stroke="white"
              stroke-opacity=".7"
              stroke-dasharray="2 4"
              vector-effect="non-scaling-stroke"
              class="cursor-move"
              @pointerdown="onDown($event, 'loupe')"
            >
              <title>Zone montrée par la loupe à 100 % : glisser pour la déplacer</title>
            </rect>
            <g v-if="isZone" class="pointer-events-none" stroke="white" fill="none" vector-effect="non-scaling-stroke">
              <template v-if="settings.blur === 'cercle'">
                <circle :cx="zone.x" :cy="zone.y" :r="zone.inner" stroke-opacity=".9" vector-effect="non-scaling-stroke" />
                <circle :cx="zone.x" :cy="zone.y" :r="zone.outer" stroke-opacity=".55" stroke-dasharray="5 5" vector-effect="non-scaling-stroke" />
              </template>
              <g v-else :transform="`translate(${zone.x} ${zone.y}) rotate(${zone.deg})`">
                <line :x1="-zone.len" :x2="zone.len" :y1="-zone.inner" :y2="-zone.inner" stroke-opacity=".9" vector-effect="non-scaling-stroke" />
                <line :x1="-zone.len" :x2="zone.len" :y1="zone.inner" :y2="zone.inner" stroke-opacity=".9" vector-effect="non-scaling-stroke" />
                <line :x1="-zone.len" :x2="zone.len" :y1="-zone.outer" :y2="-zone.outer" stroke-opacity=".55" stroke-dasharray="5 5" vector-effect="non-scaling-stroke" />
                <line :x1="-zone.len" :x2="zone.len" :y1="zone.outer" :y2="zone.outer" stroke-opacity=".55" stroke-dasharray="5 5" vector-effect="non-scaling-stroke" />
              </g>
            </g>
          </svg>
          <!-- poignée du centre de la zone nette (en HTML pour garder une taille fixe) -->
          <span
            v-if="isZone"
            class="absolute size-7 -translate-x-1/2 -translate-y-1/2 grid place-items-center cursor-move outline-none rounded-full focus-visible:ring-3 focus-visible:ring-ring/70 touch-none"
            :style="{ left: `${zone.x / shownSize[0] * 100}%`, top: `${zone.y / shownSize[1] * 100}%` }"
            tabindex="0"
            role="slider"
            aria-label="Centre de la zone nette : flèches pour le déplacer"
            :aria-valuetext="`${Math.round(settings.cx * 100)} %, ${Math.round(settings.cy * 100)} %`"
            @pointerdown="onDown($event, 'zone')"
            @pointermove="onMove"
            @pointerup="onUp"
            @pointercancel="onUp"
            @keydown="onKey"
          >
            <span class="size-4 rounded-full bg-white shadow-[0_0_0_2px_var(--primary),0_2px_6px_rgba(0,0,0,.4)]" />
          </span>
        </template>
        <template #status>
          <label class="inline-flex items-center gap-2 cursor-pointer">
            <Switch v-model="view.on" class="scale-90" />
            Loupe 100 %
          </label>
          <span v-if="view.on">glisser l'image pour se déplacer</span>
          <span v-else>{{ W }} × {{ H }} px</span>
        </template>
      </PixelStage>
    </template>

    <template #empty>
      <Button variant="outline" @click="useSample"><Sparkles /> Essayer avec l'exemple</Button>
    </template>
  </ToolLayout>
</template>
