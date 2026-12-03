<script setup lang="ts">
import { Sparkles, Undo2, Wand2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import ToolLayout from '@/components/tool/ToolLayout.vue'
import ToolSection from '@/components/tool/ToolSection.vue'
import ToolSlider from '@/components/tool/ToolSlider.vue'
import ToolExport from '@/components/tool/ToolExport.vue'
import PixelStage from '@/components/tool/PixelStage.vue'
import { useToolSettings } from '@/composables/useToolSettings'
import { usePixelPreview } from '@/composables/usePixelPreview'
import { NEUTRAL, autoLevels, isNeutral, type Adjustments } from '@/lib/adjust'
import { baseName, keepFormat } from '@/lib/image'
import { pixelClient, readPixels } from '@/lib/pixel-task'
import { drawSamplePhoto, sampleFile } from '@/lib/samples'
import { useImageStore } from '@/stores/image'
import tool from './tool'
import { processReglages } from './render'
import './reglages.css'

const store = useImageStore()
const settings = useToolSettings('reglages', { ...NEUTRAL } as Adjustments)

const client = pixelClient<Adjustments>(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'reglages' }),
  processReglages,
)
const { result, original, busy, renderFull } = usePixelPreview({ client, params: () => settings.value })

/* ---------- actions ---------- */
function auto() {
  const o = original.value
  if (!o) return
  const { black, white } = autoLevels(readPixels(o).data)
  settings.value.black = black
  settings.value.white = white
  settings.value.gamma = 1
}

const reset = (keys: (keyof Adjustments)[]) => {
  for (const k of keys) (settings.value as Record<string, unknown>)[k] = NEUTRAL[k]
}
const resetAll = () => { settings.value = { ...NEUTRAL } }
const pristine = computed(() => isNeutral(settings.value))

async function useSample() {
  await store.importFile(await sampleFile(drawSamplePhoto(), 'exemple-campagne.jpg', 'image/jpeg'))
}

/* ---------- export ---------- */
const format = computed(() => keepFormat(store.current?.blob.type))
const filename = computed(() => `${baseName(store.current?.name ?? 'image')}-regle.${format.value.ext}`)
const renderFinal = () => renderFull(format.value.type, format.value.quality)

/* ---------- histogramme du résultat ---------- */
const histo = ref<HTMLCanvasElement | null>(null)
function drawHisto() {
  const cv = histo.value, src = result.value ?? original.value
  if (!cv || !src) return
  const k = Math.min(1, 400 / Math.max(src.width, src.height))
  const small = document.createElement('canvas')
  small.width = Math.max(1, Math.round(src.width * k))
  small.height = Math.max(1, Math.round(src.height * k))
  const sx = small.getContext('2d', { willReadFrequently: true })!
  sx.drawImage(src, 0, 0, small.width, small.height)
  const d = sx.getImageData(0, 0, small.width, small.height).data
  const h = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 16) continue
    h[0]![d[i]!]!++
    h[1]![d[i + 1]!]!++
    h[2]![d[i + 2]!]!++
  }
  // échelle : on ignore les pics extrêmes (blancs ou noirs purs) pour garder la forme lisible
  const sorted = [...h[0]!, ...h[1]!, ...h[2]!].sort((a, b) => b - a)
  const top = Math.max(1, sorted[6] ?? 1)
  const x = cv.getContext('2d')!
  x.clearRect(0, 0, cv.width, cv.height)
  x.globalCompositeOperation = 'lighter'
  const colors = ['rgba(230,70,70,.75)', 'rgba(70,200,90,.75)', 'rgba(80,120,240,.75)']
  h.forEach((ch, c) => {
    x.fillStyle = colors[c]!
    x.beginPath()
    x.moveTo(0, cv.height)
    for (let v = 0; v < 256; v++) x.lineTo(v, cv.height - Math.min(1, ch[v]! / top) * cv.height)
    x.lineTo(255, cv.height)
    x.fill()
  })
  x.globalCompositeOperation = 'source-over'
}
watch([histo, result, original], drawHisto, { flush: 'post' })

/* ---------- formats et résumés ---------- */
const signed = (v: number) => (v > 0 ? `+${v}` : String(v))
const ev = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(2).replace('.', ',')} IL`
const gammaFmt = (v: number) => v.toFixed(2).replace('.', ',')
const count = (keys: (keyof Adjustments)[]) => keys.filter(k => settings.value[k] !== NEUTRAL[k]).length
const summary = (keys: (keyof Adjustments)[]) => {
  const n = count(keys)
  return n ? `${n} modifié${n > 1 ? 's' : ''}` : 'Neutre'
}
const LIGHT: (keyof Adjustments)[] = ['exposure', 'brightness', 'contrast', 'highlights', 'shadows']
const COLOR: (keyof Adjustments)[] = ['saturation', 'vibrance', 'temperature', 'tint']
const LEVELS: (keyof Adjustments)[] = ['black', 'white', 'gamma']
</script>

<template>
  <ToolLayout :tool="tool" :open-sections="['lumiere', 'couleur']">
    <template #controls>
      <ToolSection value="lumiere" title="Lumière" :summary="summary(LIGHT)">
        <ToolSlider v-model="settings.exposure" label="Exposition" :min="-2" :max="2" :step="0.05" :format="ev" />
        <ToolSlider v-model="settings.brightness" label="Luminosité" :min="-100" :max="100" :format="signed" />
        <ToolSlider v-model="settings.contrast" label="Contraste" :min="-100" :max="100" :format="signed" />
        <ToolSlider v-model="settings.highlights" label="Hautes lumières" :min="-100" :max="100" :format="signed" />
        <ToolSlider v-model="settings.shadows" label="Ombres" :min="-100" :max="100" :format="signed" />
        <Button v-if="count(LIGHT)" variant="ghost" size="sm" class="self-start" @click="reset(LIGHT)">
          <Undo2 /> Réinitialiser la lumière
        </Button>
      </ToolSection>

      <ToolSection value="couleur" title="Couleur" :summary="summary(COLOR)">
        <ToolSlider v-model="settings.saturation" label="Saturation" :min="-100" :max="100" :format="signed" />
        <ToolSlider v-model="settings.vibrance" label="Vibrance" :min="-100" :max="100" :format="signed" />
        <ToolSlider v-model="settings.temperature" label="Température (froid ↔ chaud)" :min="-100" :max="100" :format="signed" />
        <ToolSlider v-model="settings.tint" label="Teinte (vert ↔ magenta)" :min="-100" :max="100" :format="signed" />
        <p class="m-0 text-xs text-muted-foreground">
          La vibrance ravive surtout les couleurs ternes et épargne celles qui sont déjà vives.
        </p>
        <Button v-if="count(COLOR)" variant="ghost" size="sm" class="self-start" @click="reset(COLOR)">
          <Undo2 /> Réinitialiser la couleur
        </Button>
      </ToolSection>

      <ToolSection value="niveaux" title="Niveaux" :summary="summary(LEVELS)">
        <canvas
          ref="histo"
          width="256"
          height="64"
          class="w-full h-16 rounded-md bg-neutral-900"
          aria-label="Histogramme du résultat"
        />
        <ToolSlider v-model="settings.black" label="Point noir" :min="0" :max="250" />
        <ToolSlider v-model="settings.white" label="Point blanc" :min="5" :max="255" />
        <ToolSlider v-model="settings.gamma" label="Gamma (tons moyens)" :min="0.3" :max="3" :step="0.01" :format="gammaFmt" />
        <Button variant="outline" :disabled="!original" @click="auto"><Wand2 /> Auto</Button>
        <p class="m-0 text-xs text-muted-foreground">
          Auto étire l'histogramme : les tons les plus sombres deviennent noirs, les plus clairs blancs.
        </p>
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
        :disabled="!original"
        :download-label="`Télécharger le ${format.label}`"
      />
    </template>

    <template #stage>
      <PixelStage class="reglages-gris p-6 sm:p-8" :result="result" :original="original" :busy="busy">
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
