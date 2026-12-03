<script setup lang="ts">
import { Crosshair, Dices, Sparkles, Undo2 } from 'lucide-vue-next'
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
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
import { pixelClient } from '@/lib/pixel-task'
import { clamp } from '@/lib/pixels'
import { drawSamplePhoto, sampleFile } from '@/lib/samples'
import { useImageStore } from '@/stores/image'
import tool from './tool'
import { processVignettage, type VignettageParams } from './render'
import './vignettage.css'

const store = useImageStore()

const DEFAULTS: VignettageParams = {
  vignette: 60, size: 50, softness: 60, color: 'noir', vx: 0.5, vy: 0.5,
  grain: 25, grainSize: 30, grainColor: false, seed: 1,
}
const settings = useToolSettings('vignettage', { ...DEFAULTS })

const client = pixelClient<VignettageParams>(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'vignettage' }),
  processVignettage,
)
const { result, original, busy, renderFull } = usePixelPreview({ client, params: () => settings.value })

/* ---------- centre du vignettage, déplaçable sur l'aperçu ---------- */
let drag: { id: number; x: number; y: number; sx: number; sy: number; w: number; h: number } | null = null

function onDown(e: PointerEvent) {
  if (e.button !== 0) return
  e.preventDefault()
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const box = el.parentElement!.getBoundingClientRect()
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: settings.value.vx, sy: settings.value.vy, w: box.width, h: box.height }
}
function onMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  settings.value.vx = clamp(drag.sx + (e.clientX - drag.x) / drag.w)
  settings.value.vy = clamp(drag.sy + (e.clientY - drag.y) / drag.h)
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
  settings.value.vx = clamp(settings.value.vx + v[0] * step)
  settings.value.vy = clamp(settings.value.vy + v[1] * step)
}
const centered = computed(() => settings.value.vx === 0.5 && settings.value.vy === 0.5)
function recenter() {
  settings.value.vx = 0.5
  settings.value.vy = 0.5
}

/* ---------- actions ---------- */
function reroll() {
  let s = settings.value.seed
  while (s === settings.value.seed) s = 1 + Math.floor(Math.random() * 99999)
  settings.value.seed = s
}
const resetAll = () => { settings.value = { ...DEFAULTS, seed: settings.value.seed } }
const pristine = computed(() => settings.value.vignette === 0 && settings.value.grain === 0)

async function useSample() {
  await store.importFile(await sampleFile(drawSamplePhoto(), 'exemple-campagne.jpg', 'image/jpeg'))
}

/* ---------- export ---------- */
const format = computed(() => keepFormat(store.current?.blob.type))
const filename = computed(() => `${baseName(store.current?.name ?? 'image')}-argentique.${format.value.ext}`)
const renderFinal = () => renderFull(format.value.type, format.value.quality)

/* ---------- résumés ---------- */
const pct = (v: number) => `${v} %`
const vigSummary = computed(() =>
  settings.value.vignette ? `${settings.value.vignette} % · ${settings.value.color}` : 'Aucun')
const grainSummary = computed(() =>
  settings.value.grain ? `${settings.value.grain} % · ${settings.value.grainColor ? 'coloré' : 'mono'}` : 'Aucun')
</script>

<template>
  <ToolLayout :tool="tool" :open-sections="['vignettage', 'grain']">
    <template #controls>
      <ToolSection value="vignettage" title="Vignettage" :summary="vigSummary">
        <ToolSlider v-model="settings.vignette" label="Intensité" :min="0" :max="100" :format="pct" />
        <ToolSlider v-model="settings.size" label="Taille" :min="0" :max="100" />
        <ToolSlider v-model="settings.softness" label="Douceur" :min="0" :max="100" />
        <ToggleGroup
          :model-value="settings.color"
          type="single"
          variant="outline"
          class="w-full"
          aria-label="Couleur du vignettage"
          @update:model-value="v => { if (v) settings.color = v as 'noir' | 'blanc' }"
        >
          <ToggleGroupItem value="noir" class="flex-1">Bords sombres</ToggleGroupItem>
          <ToggleGroupItem value="blanc" class="flex-1">Bords clairs</ToggleGroupItem>
        </ToggleGroup>
        <div class="flex items-center gap-2">
          <p class="m-0 text-xs text-muted-foreground flex-1">
            Faites glisser le centre sur l'aperçu pour attirer l'œil ailleurs qu'au milieu.
          </p>
          <Button variant="outline" size="sm" :disabled="centered" @click="recenter"><Crosshair /> Recentrer</Button>
        </div>
      </ToolSection>

      <ToolSection value="grain" title="Grain" :summary="grainSummary">
        <ToolSlider v-model="settings.grain" label="Quantité" :min="0" :max="100" :format="pct" />
        <ToolSlider v-model="settings.grainSize" label="Taille du grain" :min="0" :max="100" />
        <div class="flex items-center justify-between gap-3">
          <Label for="vig-couleur" class="text-[13px] font-normal">Grain coloré</Label>
          <Switch id="vig-couleur" v-model="settings.grainColor" />
        </div>
        <Button variant="outline" :disabled="!settings.grain" @click="reroll"><Dices /> Autre tirage</Button>
        <p class="m-0 text-xs text-muted-foreground">
          La taille du grain suit celle de l'image : l'aperçu et le fichier exporté ont la même allure.
        </p>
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
        :disabled="!original || pristine"
        :download-label="`Télécharger le ${format.label}`"
      />
    </template>

    <template #stage>
      <PixelStage class="vignettage-chambre p-6 sm:p-8" :result="result" :original="original" :busy="busy">
        <template #overlay>
          <span
            v-if="settings.vignette > 0"
            class="absolute size-8 -translate-x-1/2 -translate-y-1/2 grid place-items-center cursor-move rounded-full touch-none outline-none focus-visible:ring-3 focus-visible:ring-ring/70"
            :style="{ left: `${settings.vx * 100}%`, top: `${settings.vy * 100}%` }"
            tabindex="0"
            role="slider"
            aria-label="Centre du vignettage : flèches pour le déplacer"
            :aria-valuetext="`${Math.round(settings.vx * 100)} %, ${Math.round(settings.vy * 100)} %`"
            @pointerdown="onDown"
            @pointermove="onMove"
            @pointerup="onUp"
            @pointercancel="onUp"
            @keydown="onKey"
          >
            <span class="size-5 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.4),0_2px_6px_rgba(0,0,0,.4)] grid place-items-center">
              <span class="size-1.5 rounded-full bg-white" />
            </span>
          </span>
        </template>
        <template #status>
          <span>{{ store.current?.width }} × {{ store.current?.height }} px · {{ format.label }}</span>
        </template>
      </PixelStage>
    </template>

    <template #empty>
      <Button variant="outline" @click="useSample"><Sparkles /> Essayer avec l'exemple</Button>
    </template>
  </ToolLayout>
</template>
