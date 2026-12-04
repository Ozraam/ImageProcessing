<script setup lang="ts">
import { Sparkles, TriangleAlert, Undo2 } from 'lucide-vue-next'
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import ToolLayout from '@/components/tool/ToolLayout.vue'
import ToolSection from '@/components/tool/ToolSection.vue'
import ToolSlider from '@/components/tool/ToolSlider.vue'
import ToolColor from '@/components/tool/ToolColor.vue'
import ToolExport from '@/components/tool/ToolExport.vue'
import PixelStage from '@/components/tool/PixelStage.vue'
import { useToolSettings } from '@/composables/useToolSettings'
import { usePixelPreview } from '@/composables/usePixelPreview'
import { baseName, keepFormat } from '@/lib/image'
import { pixelClient } from '@/lib/pixel-task'
import { drawSampleCutout, sampleFile } from '@/lib/samples'
import { useImageStore } from '@/stores/image'
import tool from './tool'
import { processAutocollant, type AutocollantParams } from './render'
import './autocollant.css'

const store = useImageStore()

const DEFAULTS: AutocollantParams = {
  border: 45, smooth: 40, color: '#ffffff', holes: true,
  gloss: 35,
  shadow: 40, shadowBlur: 35, shadowDist: 30,
  peel: 0,
}
const settings = useToolSettings('autocollant', { ...DEFAULTS })

const client = pixelClient<AutocollantParams>(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'autocollant' }),
  processAutocollant,
)
const { result, original, busy, renderFull } = usePixelPreview({ client, params: () => settings.value })

const resetAll = () => { settings.value = { ...DEFAULTS } }
async function useSample() {
  await store.importFile(await sampleFile(drawSampleCutout(), 'exemple-tasse.png'))
}

/* ---------- export : toujours un format qui garde la transparence ---------- */
const format = computed(() => keepFormat(store.current?.blob.type, true))
const filename = computed(() => `${baseName(store.current?.name ?? 'image')}-autocollant.${format.value.ext}`)
const renderFinal = () => renderFull(format.value.type, format.value.quality)

/** Taille approximative du fichier exporté, déduite de l'aperçu réduit */
const outSize = computed(() => {
  const r = result.value, o = original.value, s = store.current
  if (!r || !o || !s) return ''
  const k = s.width / o.width
  return `${Math.round(r.width * k)} × ${Math.round(r.height * k)}`
})

/* ---------- résumés ---------- */
const pct = (v: number) => `${v} %`
const swatches = ['#ffffff', '#f6efe0', '#111111', '#f9d34a', '#8ed1fc', '#f7a8c4']
const borderSummary = computed(() => (settings.value.border ? `${settings.value.border} %` : 'Aucun'))
const finishSummary = computed(() => {
  const s = settings.value
  const parts = [s.gloss ? 'reflet' : '', s.shadow ? 'ombre' : '', s.peel ? 'coin décollé' : ''].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Mat'
})
</script>

<template>
  <ToolLayout :tool="tool" :open-sections="['contour', 'finition']">
    <template #controls>
      <ToolSection value="contour" title="Contour" :summary="borderSummary">
        <ToolSlider v-model="settings.border" label="Épaisseur" :min="0" :max="100" :format="pct" />
        <ToolSlider v-model="settings.smooth" label="Arrondi des creux" :min="0" :max="100" />
        <ToolColor v-model="settings.color" label="Couleur du contour" :swatches="swatches" />
        <div class="flex items-center justify-between gap-3">
          <Label for="ac-trous" class="text-[13px] font-normal">Boucher les trous du sujet</Label>
          <Switch id="ac-trous" v-model="settings.holes" />
        </div>
      </ToolSection>

      <ToolSection value="finition" title="Finition" :summary="finishSummary">
        <ToolSlider v-model="settings.gloss" label="Reflet vinyle" :min="0" :max="100" :format="pct" />
        <ToolSlider v-model="settings.peel" label="Coin décollé" :min="0" :max="100" />
        <ToolSlider v-model="settings.shadow" label="Ombre" :min="0" :max="100" :format="pct" />
        <template v-if="settings.shadow > 0">
          <ToolSlider v-model="settings.shadowBlur" label="Flou de l'ombre" :min="0" :max="100" />
          <ToolSlider v-model="settings.shadowDist" label="Distance de l'ombre" :min="0" :max="100" />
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
        :disabled="!original"
        :download-label="`Télécharger le ${format.label}`"
      />
    </template>

    <template #stage>
      <div
        v-if="store.current && !store.current.hasAlpha"
        class="flex gap-2.5 items-start rounded-lg bg-warn text-warn-foreground px-3 py-2.5 text-[13px]"
        role="note"
      >
        <TriangleAlert class="size-4 shrink-0 mt-0.5" />
        <span>
          Cette image n'a pas de transparence : le sticker prend la forme du rectangle entier.
          Effacez d'abord le fond, par exemple avec la
          <RouterLink to="/outils/gomme-magique" class="underline font-medium">Gomme magique</RouterLink>.
        </span>
      </div>
      <PixelStage class="autocollant-planche p-6 sm:p-8" :result="result" :original="original" :busy="busy" :shadow="false">
        <template #status>
          <span v-if="outSize">≈ {{ outSize }} px · {{ format.label }}</span>
        </template>
      </PixelStage>
    </template>

    <template #empty>
      <Button variant="outline" @click="useSample"><Sparkles /> Essayer avec l'exemple</Button>
    </template>
  </ToolLayout>
</template>
