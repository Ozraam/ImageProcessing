<script setup lang="ts">
import { Sparkles } from 'lucide-vue-next'
import { computed, shallowRef, watch } from 'vue'
import { Button } from '@/components/ui/button'
import ToolLayout from '@/components/tool/ToolLayout.vue'
import ToolSection from '@/components/tool/ToolSection.vue'
import ToolSlider from '@/components/tool/ToolSlider.vue'
import ToolExport from '@/components/tool/ToolExport.vue'
import PixelStage from '@/components/tool/PixelStage.vue'
import { useToolSettings } from '@/composables/useToolSettings'
import { usePixelPreview } from '@/composables/usePixelPreview'
import { applyAdjustments } from '@/lib/adjust'
import { baseName, createCanvas, keepFormat } from '@/lib/image'
import { pixelClient } from '@/lib/pixel-task'
import { drawSamplePhoto, sampleFile } from '@/lib/samples'
import { cn } from '@/lib/utils'
import { useImageStore } from '@/stores/image'
import tool from './tool'
import { PRESETS, adjustmentsFor, presetById } from './presets'
import { processFiltres, type FiltresParams } from './render'
import './filtres.css'

const store = useImageStore()
const settings = useToolSettings('filtres', { preset: '', intensity: 100 } as FiltresParams)

const client = pixelClient<FiltresParams>(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'filtres' }),
  processFiltres,
)
const { result, original, busy, renderFull } = usePixelPreview({ client, params: () => settings.value })

/* ---------- vignettes : chaque filtre appliqué à une petite version de l'image ---------- */
const THUMB = 168
const thumbs = shallowRef<Record<string, string>>({})
watch(original, o => {
  if (!o) { thumbs.value = {}; return }
  const k = Math.min(1, THUMB / Math.max(o.width, o.height))
  const c = createCanvas(o.width * k, o.height * k)
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(o, 0, 0, c.width, c.height)
  const base = x.getImageData(0, 0, c.width, c.height)
  const out: Record<string, string> = { '': c.toDataURL('image/jpeg', 0.85) }
  for (const p of PRESETS) {
    const img = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height)
    applyAdjustments(img.data, adjustmentsFor(p.id)!)
    x.putImageData(img, 0, 0)
    out[p.id] = c.toDataURL('image/jpeg', 0.85)
  }
  thumbs.value = out
}, { immediate: true })

const choices = computed(() => [{ id: '', label: 'Original' }, ...PRESETS])

function choose(id: string) {
  // revenir à un filtre après « Original » : l'intensité repart à fond si elle était nulle
  if (id && settings.value.intensity === 0) settings.value.intensity = 100
  settings.value.preset = id
}

async function useSample() {
  await store.importFile(await sampleFile(drawSamplePhoto(), 'exemple-campagne.jpg', 'image/jpeg'))
}

/* ---------- export ---------- */
const current = computed(() => presetById(settings.value.preset))
const format = computed(() => keepFormat(store.current?.blob.type))
const filename = computed(() =>
  `${baseName(store.current?.name ?? 'image')}-${current.value?.id ?? 'original'}.${format.value.ext}`)
const renderFinal = () => renderFull(format.value.type, format.value.quality)
const pct = (v: number) => `${v} %`
</script>

<template>
  <ToolLayout :tool="tool" :open-sections="['filtre', 'intensite']">
    <template #controls>
      <ToolSection value="filtre" title="Filtre" :summary="current?.label ?? 'Original'">
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 gap-2">
          <button
            v-for="p in choices"
            :key="p.id"
            type="button"
            :aria-pressed="settings.preset === p.id"
            :class="cn(
              'group rounded-md border p-1 flex flex-col gap-1 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              settings.preset === p.id ? 'border-primary bg-primary/10' : 'hover:bg-secondary/60',
            )"
            @click="choose(p.id)"
          >
            <span class="block aspect-[4/3] rounded-[3px] overflow-hidden bg-muted">
              <img
                v-if="thumbs[p.id]"
                :src="thumbs[p.id]"
                alt=""
                class="size-full object-cover"
              />
            </span>
            <span class="px-1 pb-0.5 text-[13px]" :class="settings.preset === p.id && 'font-semibold text-primary'">
              {{ p.label }}
            </span>
          </button>
        </div>
      </ToolSection>

      <ToolSection value="intensite" title="Intensité" :summary="current ? pct(settings.intensity) : '—'">
        <ToolSlider
          v-model="settings.intensity"
          label="Mélange avec l'original"
          :min="0"
          :max="100"
          :format="pct"
        />
        <p class="m-0 text-xs text-muted-foreground">
          Pour aller plus loin, continuez avec le résultat dans l'outil Réglages.
        </p>
      </ToolSection>
    </template>

    <template #export>
      <ToolExport
        :tool="tool"
        :filename="filename"
        :render="renderFinal"
        :disabled="!original || !current || settings.intensity === 0"
        :download-label="`Télécharger le ${format.label}`"
      />
    </template>

    <template #stage>
      <PixelStage class="filtres-planche px-6 py-10 sm:px-8" :result="result" :original="original" :busy="busy">
        <template #status>
          <span>{{ current?.label ?? 'Original' }}<template v-if="current"> · {{ settings.intensity }} %</template></span>
        </template>
      </PixelStage>
    </template>

    <template #empty>
      <Button variant="outline" @click="useSample"><Sparkles /> Essayer avec l'exemple</Button>
    </template>
  </ToolLayout>
</template>
