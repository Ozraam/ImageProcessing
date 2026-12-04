<script setup lang="ts">
import { AlignCenter, AlignLeft, AlignRight, Bold, Crosshair, ImagePlus, Sparkles, Undo2 } from 'lucide-vue-next'
import { useFileDialog } from '@vueuse/core'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import ToolLayout from '@/components/tool/ToolLayout.vue'
import ToolSection from '@/components/tool/ToolSection.vue'
import ToolSlider from '@/components/tool/ToolSlider.vue'
import ToolColor from '@/components/tool/ToolColor.vue'
import ToolStage from '@/components/tool/ToolStage.vue'
import ToolExport from '@/components/tool/ToolExport.vue'
import { useToolSettings } from '@/composables/useToolSettings'
import { encodeCanvas, newCanvas, context2d } from '@/lib/canvas'
import { baseName, keepFormat } from '@/lib/image'
import { clamp } from '@/lib/pixels'
import { drawSamplePhoto, sampleFile } from '@/lib/samples'
import { useImageStore } from '@/stores/image'
import tool from './tool'
import { FONTS, drawTexte, ensureFont, type Corner, type TexteParams } from './render'
import './texte.css'
import './texte-polices.css'

const store = useImageStore()

const NO_LOGO = 'aucun'
const DEFAULTS: TexteParams = {
  mode: 'texte', text: 'Votre texte', font: 'bricolage', bold: true,
  size: 12, color: '#ffffff', opacity: 100, rotation: 0, align: 'center', x: 0.5, y: 0.5,
  stroke: 0, strokeColor: '#000000', shadow: 40,
  spacing: 40, angle: -30,
  logoId: NO_LOGO, logoCorner: 'bd', logoSize: 18, logoMargin: 3, logoOpacity: 90,
}
const settings = useToolSettings('texte', { ...DEFAULTS })

/* ---------- images : aperçu réduit de l'image en cours, et logo ---------- */
const PREVIEW = 1400
const preview = shallowRef<ImageBitmap | null>(null)
const logoImg = shallowRef<ImageBitmap | null>(null)
const view = ref<HTMLCanvasElement | null>(null)

const logoEntry = computed(() =>
  settings.value.logoId === NO_LOGO ? null : store.images.find(i => i.id === settings.value.logoId) ?? null)
const logoChoices = computed(() => store.images.filter(i => i.id !== store.current?.id))

async function bitmap(blob: Blob, w: number, h: number, max: number) {
  const k = Math.min(1, max / Math.max(w, h))
  return k < 1
    ? createImageBitmap(blob, { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high' })
    : createImageBitmap(blob)
}

let previewToken = 0
watch(() => store.current?.id, async () => {
  const s = store.current, t = ++previewToken
  preview.value?.close()
  preview.value = null
  if (!s) return
  try {
    const b = await bitmap(s.blob, s.width, s.height, PREVIEW)
    if (t !== previewToken) { b.close(); return }
    preview.value = b
  } catch {
    toast.error('Impossible de lire cette image.')
  }
}, { immediate: true })

let logoToken = 0
watch(() => logoEntry.value?.id, async () => {
  const l = logoEntry.value, t = ++logoToken
  logoImg.value?.close()
  logoImg.value = null
  if (!l) return
  const b = await bitmap(l.blob, l.width, l.height, 1000).catch(() => null)
  if (t !== logoToken) { b?.close(); return }
  logoImg.value = b
}, { immediate: true })

/* ---------- aperçu ---------- */
let frame = 0
function scheduleDraw() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(async () => {
    const cv = view.value, src = preview.value
    if (!cv || !src) return
    const p = { ...settings.value }
    await ensureFont(p)
    if (cv.width !== src.width) cv.width = src.width
    if (cv.height !== src.height) cv.height = src.height
    drawTexte(context2d(cv), cv.width, cv.height, src, logoImg.value, p)
  })
}
watch([view, preview, logoImg, () => JSON.stringify(settings.value)], scheduleDraw, { flush: 'post' })
// une police qui finit de se charger : on redessine
const onFonts = () => scheduleDraw()
document.fonts?.addEventListener('loadingdone', onFonts)
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  document.fonts?.removeEventListener('loadingdone', onFonts)
  previewToken++
  logoToken++
  preview.value?.close()
  logoImg.value?.close()
})

/* ---------- déplacement du texte sur l'aperçu ---------- */
let drag: { id: number; x: number; y: number; sx: number; sy: number; w: number; h: number } | null = null
function onDown(e: PointerEvent) {
  if (e.button !== 0 || settings.value.mode !== 'texte') return
  e.preventDefault()
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const box = el.getBoundingClientRect()
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: settings.value.x, sy: settings.value.y, w: box.width, h: box.height }
}
function onMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  settings.value.x = clamp(drag.sx + (e.clientX - drag.x) / drag.w)
  settings.value.y = clamp(drag.sy + (e.clientY - drag.y) / drag.h)
}
function onUp(e: PointerEvent) {
  if (drag?.id === e.pointerId) drag = null
}
function onKey(e: KeyboardEvent) {
  const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  const v = d[e.key]
  if (!v) return
  e.preventDefault()
  const step = e.shiftKey ? 0.05 : 0.01
  settings.value.x = clamp(settings.value.x + v[0] * step)
  settings.value.y = clamp(settings.value.y + v[1] * step)
}
const centered = computed(() => settings.value.x === 0.5 && settings.value.y === 0.5)
function recenter() {
  settings.value.x = 0.5
  settings.value.y = 0.5
}

/* ---------- mode : un filigrane est plus petit et plus discret qu'un titre ---------- */
function setMode(v: unknown) {
  const s = settings.value
  if (!v || v === s.mode) return
  s.mode = v as TexteParams['mode']
  if (s.mode === 'filigrane') {
    if (s.opacity === 100) s.opacity = 30
    if (s.size > 8) s.size = 5
  } else {
    if (s.opacity === 30) s.opacity = 100
    if (s.size === 5) s.size = 12
  }
}

/* ---------- logo ---------- */
const { open: openLogo, onChange: onLogoFile, reset: resetLogoDialog } = useFileDialog({ accept: 'image/*', multiple: false, reset: true })
onLogoFile(async files => {
  const f = files?.[0]
  resetLogoDialog()
  if (!f) return
  try {
    // le logo rejoint les images de la session, sans remplacer l'image en cours
    const img = await store.importFile(f, false)
    settings.value.logoId = img.id
    toast.success(`${f.name} ajouté comme logo`)
  } catch {
    toast.error('Impossible de lire ce logo.')
  }
})
const corners: { value: Corner; label: string }[] = [
  { value: 'hg', label: 'En haut à gauche' },
  { value: 'hd', label: 'En haut à droite' },
  { value: 'bg', label: 'En bas à gauche' },
  { value: 'bd', label: 'En bas à droite' },
  { value: 'centre', label: 'Au centre' },
]

/* ---------- actions ---------- */
const resetAll = () => { settings.value = { ...DEFAULTS, text: settings.value.text, logoId: settings.value.logoId } }
async function useSample() {
  await store.importFile(await sampleFile(drawSamplePhoto(), 'exemple-campagne.jpg', 'image/jpeg'))
  settings.value.text = 'Souvenirs de campagne'
  settings.value.font = 'playfair'
  settings.value.y = 0.22
  settings.value.size = 8
}

/* ---------- export ---------- */
const format = computed(() => keepFormat(store.current?.blob.type))
const filename = computed(() => `${baseName(store.current?.name ?? 'image')}-texte.${format.value.ext}`)
const hasContent = computed(() => !!settings.value.text.trim() || !!logoEntry.value)

async function renderFinal(): Promise<Blob> {
  const s = store.current
  if (!s) throw new Error('Aucune image')
  const p = { ...settings.value }
  await ensureFont(p)
  const src = await createImageBitmap(s.blob)
  const logo = logoEntry.value ? await createImageBitmap(logoEntry.value.blob) : null
  try {
    const c = newCanvas(s.width, s.height)
    drawTexte(context2d(c), s.width, s.height, src, logo, p)
    return await encodeCanvas(c, format.value.type, format.value.quality)
  } finally {
    src.close()
    logo?.close()
  }
}

/* ---------- formats et résumés ---------- */
const pct = (v: number) => `${v} %`
const deg = (v: number) => `${v}°`
const sizeFmt = (v: number) => `${String(v).replace('.', ',')} %`
const swatches = ['#ffffff', '#000000', '#f4efe6', '#f9d34a', '#e4572e', '#1f5fa8']
const textSummary = computed(() => (settings.value.text.trim() ? (settings.value.mode === 'filigrane' ? 'Filigrane' : 'Titre') : 'Aucun'))
const styleSummary = computed(() => FONTS.find(f => f.id === settings.value.font)?.label.split(' ')[0] ?? '')
const logoSummary = computed(() => (logoEntry.value ? corners.find(c => c.value === settings.value.logoCorner)?.label ?? '' : 'Aucun'))
</script>

<template>
  <ToolLayout :tool="tool" :open-sections="['texte', 'style']">
    <template #controls>
      <ToolSection value="texte" title="Texte" :summary="textSummary">
        <ToggleGroup
          :model-value="settings.mode"
          type="single"
          variant="outline"
          class="w-full"
          aria-label="Type de texte"
          @update:model-value="setMode"
        >
          <ToggleGroupItem value="texte" class="flex-1">Titre</ToggleGroupItem>
          <ToggleGroupItem value="filigrane" class="flex-1">Filigrane répété</ToggleGroupItem>
        </ToggleGroup>
        <div class="flex flex-col gap-1.5">
          <Label for="tx-texte" class="text-[13px] font-normal">Texte (plusieurs lignes possibles)</Label>
          <textarea
            id="tx-texte"
            v-model="settings.text"
            rows="2"
            class="w-full rounded-md border border-input bg-transparent dark:bg-input/30 px-3 py-2 text-sm shadow-xs outline-none resize-y focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
          />
        </div>
        <template v-if="settings.mode === 'texte'">
          <ToolSlider v-model="settings.rotation" label="Rotation" :min="-180" :max="180" :format="deg" />
          <div class="flex items-center gap-2">
            <p class="m-0 text-xs text-muted-foreground flex-1">Faites glisser le texte sur l'aperçu pour le placer.</p>
            <Button variant="outline" size="sm" :disabled="centered" @click="recenter"><Crosshair /> Centrer</Button>
          </div>
        </template>
        <template v-else>
          <ToolSlider v-model="settings.angle" label="Angle" :min="-90" :max="90" :format="deg" />
          <ToolSlider v-model="settings.spacing" label="Espacement" :min="0" :max="100" />
        </template>
      </ToolSection>

      <ToolSection value="style" title="Style" :summary="styleSummary">
        <div class="flex items-center gap-2">
          <Select v-model="settings.font">
            <SelectTrigger class="flex-1 bg-background" aria-label="Police"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="f in FONTS" :key="f.id" :value="f.id">
                <span :style="{ fontFamily: `'${f.family}'` }">{{ f.label }}</span>
              </SelectItem>
            </SelectContent>
          </Select>
          <Toggle v-model="settings.bold" variant="outline" aria-label="Gras" title="Gras"><Bold /></Toggle>
        </div>
        <ToolSlider v-model="settings.size" label="Taille" :min="1" :max="40" :step="0.5" :format="sizeFmt" />
        <ToggleGroup
          v-if="settings.mode === 'texte'"
          :model-value="settings.align"
          type="single"
          variant="outline"
          class="w-full"
          aria-label="Alignement des lignes"
          @update:model-value="v => { if (v) settings.align = v as TexteParams['align'] }"
        >
          <ToggleGroupItem value="left" class="flex-1" aria-label="À gauche"><AlignLeft /></ToggleGroupItem>
          <ToggleGroupItem value="center" class="flex-1" aria-label="Centré"><AlignCenter /></ToggleGroupItem>
          <ToggleGroupItem value="right" class="flex-1" aria-label="À droite"><AlignRight /></ToggleGroupItem>
        </ToggleGroup>
        <ToolColor v-model="settings.color" label="Couleur" :swatches="swatches" />
        <ToolSlider v-model="settings.opacity" label="Opacité" :min="5" :max="100" :format="pct" />
        <ToolSlider v-model="settings.stroke" label="Contour" :min="0" :max="100" />
        <div v-if="settings.stroke > 0" class="flex items-center justify-between gap-2">
          <span class="text-[13px]">Couleur du contour</span>
          <input
            v-model="settings.strokeColor"
            type="color"
            aria-label="Couleur du contour"
            class="h-7 w-14 rounded-md border cursor-pointer bg-transparent p-0.5"
          />
        </div>
        <ToolSlider v-model="settings.shadow" label="Ombre" :min="0" :max="100" />
      </ToolSection>

      <ToolSection value="logo" title="Logo" :summary="logoSummary">
        <div class="flex items-center gap-2">
          <Select v-model="settings.logoId">
            <SelectTrigger class="flex-1 min-w-0 bg-background" aria-label="Logo"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem :value="NO_LOGO">Aucun logo</SelectItem>
              <SelectItem v-for="i in logoChoices" :key="i.id" :value="i.id">
                <img :src="i.url" alt="" class="size-5 object-contain rounded-sm stage-checker" />
                <span class="truncate max-w-[180px]">{{ i.name }}</span>
              </SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" title="Importer un logo" aria-label="Importer un logo" @click="openLogo()">
            <ImagePlus />
          </Button>
        </div>
        <p v-if="!logoEntry" class="m-0 text-xs text-muted-foreground">
          Choisissez une image de la session ou importez un logo (un PNG transparent de préférence) :
          il s'ajoute à vos images sans remplacer l'image en cours.
        </p>
        <template v-else>
          <Select v-model="settings.logoCorner">
            <SelectTrigger class="w-full bg-background" aria-label="Position du logo"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="c in corners" :key="c.value" :value="c.value">{{ c.label }}</SelectItem>
            </SelectContent>
          </Select>
          <ToolSlider v-model="settings.logoSize" label="Largeur" :min="3" :max="60" :format="pct" />
          <ToolSlider v-if="settings.logoCorner !== 'centre'" v-model="settings.logoMargin" label="Marge" :min="0" :max="20" :step="0.5" :format="sizeFmt" />
          <ToolSlider v-model="settings.logoOpacity" label="Opacité" :min="5" :max="100" :format="pct" />
        </template>
      </ToolSection>
    </template>

    <template #export>
      <Button variant="ghost" class="w-full" @click="resetAll">
        <Undo2 /> Réglages par défaut
      </Button>
      <ToolExport
        :tool="tool"
        :filename="filename"
        :render="renderFinal"
        :disabled="!preview || !hasContent"
        :download-label="`Télécharger le ${format.label}`"
      />
    </template>

    <template #stage>
      <ToolStage class="texte-table p-6 sm:p-8" :busy="!preview">
        <div class="relative max-w-full">
          <canvas
            ref="view"
            width="10"
            height="10"
            aria-label="Aperçu du résultat"
            class="block max-w-full max-h-[70vh] w-auto h-auto shadow-[0_8px_24px_rgba(0,0,0,.25)]"
          />
          <div
            v-if="settings.mode === 'texte' && preview"
            class="absolute inset-0 cursor-move touch-none"
            @pointerdown="onDown"
            @pointermove="onMove"
            @pointerup="onUp"
            @pointercancel="onUp"
          >
            <span
              class="absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary/80 shadow-[0_0_0_1px_rgba(0,0,0,.4)] outline-none focus-visible:ring-3 focus-visible:ring-ring/70"
              :style="{ left: `${settings.x * 100}%`, top: `${settings.y * 100}%` }"
              tabindex="0"
              role="slider"
              aria-label="Position du texte : flèches pour le déplacer"
              :aria-valuetext="`${Math.round(settings.x * 100)} %, ${Math.round(settings.y * 100)} %`"
              @keydown="onKey"
            />
          </div>
        </div>
        <template #status>
          <span>{{ store.current?.width }} × {{ store.current?.height }} px · {{ format.label }}</span>
        </template>
      </ToolStage>
    </template>

    <template #empty>
      <Button variant="outline" @click="useSample"><Sparkles /> Essayer avec l'exemple</Button>
    </template>
  </ToolLayout>
</template>
