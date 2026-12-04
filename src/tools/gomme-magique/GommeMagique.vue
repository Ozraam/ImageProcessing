<script setup lang="ts">
import { Redo2, RotateCcw, Sparkles, Undo2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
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
import { drawSampleStudio, sampleFile } from '@/lib/samples'
import { useImageStore } from '@/stores/image'
import tool from './tool'
import { processGomme, type GommeClick, type GommeParams } from './render'
import './gomme.css'

const store = useImageStore()

const settings = useToolSettings('gomme-magique', {
  tol: 15,
  global: false,
  feather: 1,
  defringe: true,
  /** Clics de l'image en cours (et ceux qu'on peut rétablir) */
  imageId: '' as string,
  clicks: [] as GommeClick[],
  redo: [] as GommeClick[],
})

// Les clics ne valent que pour l'image sur laquelle ils ont été faits
watch(() => store.current?.id, id => {
  if (!id || id === settings.value.imageId) return
  settings.value.imageId = id
  settings.value.clicks = []
  settings.value.redo = []
}, { immediate: true })

const client = pixelClient<GommeParams>(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'gomme-magique' }),
  processGomme,
)
const params = (): GommeParams => ({
  clicks: settings.value.clicks,
  feather: settings.value.feather,
  defringe: settings.value.defringe,
})
const { result, original, busy, renderFull } = usePixelPreview({ client, params })

/* ---------- clics sur l'aperçu ---------- */
function onClick(e: PointerEvent) {
  if (e.button !== 0) return
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const x = clamp((e.clientX - box.left) / box.width)
  const y = clamp((e.clientY - box.top) / box.height)
  settings.value.clicks = [...settings.value.clicks, { x, y, tol: settings.value.tol, global: settings.value.global }]
  settings.value.redo = []
}

const canUndo = computed(() => settings.value.clicks.length > 0)
const canRedo = computed(() => settings.value.redo.length > 0)
function undo() {
  const c = settings.value.clicks
  if (!c.length) return
  settings.value.redo = [...settings.value.redo, c[c.length - 1]!]
  settings.value.clicks = c.slice(0, -1)
}
function redo() {
  const r = settings.value.redo
  if (!r.length) return
  settings.value.clicks = [...settings.value.clicks, r[r.length - 1]!]
  settings.value.redo = r.slice(0, -1)
}
function restart() {
  settings.value.redo = [...settings.value.redo, ...[...settings.value.clicks].reverse()]
  settings.value.clicks = []
}

/** Ctrl + Z / Ctrl + Maj + Z (ou Ctrl + Y), sauf pendant une saisie */
function onKey(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement)?.closest('input, textarea, [contenteditable]')) return
  const k = e.key.toLowerCase()
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
  else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo() }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

/* ---------- exemple ---------- */
async function useSample() {
  await store.importFile(await sampleFile(drawSampleStudio(), 'exemple-studio.jpg', 'image/jpeg'))
}

/* ---------- export : toujours un format qui garde la transparence ---------- */
const format = computed(() => keepFormat(store.current?.blob.type, true))
const filename = computed(() => `${baseName(store.current?.name ?? 'image')}-detoure.${format.value.ext}`)
const renderFinal = () => renderFull(format.value.type, format.value.quality)

/* ---------- résumés ---------- */
const pct = (v: number) => `${v} %`
const px = (v: number) => (v ? `${String(v).replace('.', ',')} px` : 'aucun')
const clickSummary = computed(() => {
  const n = settings.value.clicks.length
  return n ? `${n} zone${n > 1 ? 's' : ''}` : 'Aucune zone'
})
const pointerLabel = computed(() =>
  settings.value.global ? 'Cliquer pour effacer cette couleur partout' : 'Cliquer pour effacer la zone')
</script>

<template>
  <ToolLayout :tool="tool" :open-sections="['gomme', 'bord']">
    <template #controls>
      <ToolSection value="gomme" title="Gomme" :summary="clickSummary">
        <ToolSlider v-model="settings.tol" label="Tolérance" :min="0" :max="100" :format="pct" />
        <ToggleGroup
          :model-value="settings.global ? 'global' : 'contigu'"
          type="single"
          variant="outline"
          class="w-full"
          aria-label="Zone effacée"
          @update:model-value="v => { if (v) settings.global = v === 'global' }"
        >
          <ToggleGroupItem value="contigu" class="flex-1">Zone touchée</ToggleGroupItem>
          <ToggleGroupItem value="global" class="flex-1">Toute la couleur</ToggleGroupItem>
        </ToggleGroup>
        <p class="m-0 text-xs text-muted-foreground">
          Cliquez sur le fond dans l'aperçu. La tolérance et le mode s'appliquent aux clics suivants :
          réglez-les avant de cliquer, ou annulez puis recommencez.
        </p>
        <div class="grid grid-cols-3 gap-2">
          <Button variant="outline" size="sm" :disabled="!canUndo" title="Ctrl + Z" @click="undo"><Undo2 /> Annuler</Button>
          <Button variant="outline" size="sm" :disabled="!canRedo" title="Ctrl + Maj + Z" @click="redo"><Redo2 /> Rétablir</Button>
          <Button variant="outline" size="sm" :disabled="!canUndo" @click="restart"><RotateCcw /> Tout</Button>
        </div>
      </ToolSection>

      <ToolSection value="bord" title="Bord" :summary="px(settings.feather)">
        <ToolSlider v-model="settings.feather" label="Adoucissement" :min="0" :max="10" :step="0.5" :format="px" />
        <div class="flex items-center justify-between gap-3">
          <Label for="gm-defringe" class="text-[13px] font-normal">Retirer le liseré du fond</Label>
          <Switch id="gm-defringe" v-model="settings.defringe" />
        </div>
        <p class="m-0 text-xs text-muted-foreground">
          Le défrangeage rend semi-transparents les pixels du bord qui mélangent le sujet et le fond,
          et en retire la couleur du fond : pas d'auréole une fois l'image posée sur une autre couleur.
        </p>
      </ToolSection>
    </template>

    <template #export>
      <ToolExport
        :tool="tool"
        :filename="filename"
        :render="renderFinal"
        :disabled="!original || !canUndo"
        :download-label="`Télécharger le ${format.label}`"
      />
    </template>

    <template #stage>
      <PixelStage class="gomme-damier p-6 sm:p-8" :result="result" :original="original" :busy="busy" :shadow="false">
        <template #overlay>
          <div
            class="absolute inset-0 cursor-crosshair"
            role="button"
            :aria-label="pointerLabel"
            :title="pointerLabel"
            @pointerdown="onClick"
          />
          <span
            v-for="(c, i) in settings.clicks"
            :key="i"
            class="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary shadow-[0_0_0_1px_rgba(0,0,0,.35)] pointer-events-none"
            :style="{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }"
          />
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
