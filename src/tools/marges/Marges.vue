<script setup lang="ts">
import { Link2, Link2Off, Sparkles, Undo2 } from 'lucide-vue-next'
import { computed, shallowRef, watch } from 'vue'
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
import { pixelClient, readPixels } from '@/lib/pixel-task'
import { drawSampleCutout, sampleFile } from '@/lib/samples'
import { cn } from '@/lib/utils'
import { useImageStore } from '@/stores/image'
import tool from './tool'
import { RATIOS, layout, needsAlpha, processMarges, type Fill, type MargesParams } from './render'
import './marges.css'

/** Au-delà, les navigateurs refusent souvent de créer le canvas */
const MAX_SIDE = 16000
const MAX_AREA = 120_000_000

const store = useImageStore()

type Settings = Omit<MargesParams, 'bbox'>
const DEFAULTS: Settings = {
  mode: 'marges', unit: 'pct', linked: true, top: 10, right: 10, bottom: 10, left: 10,
  ratio: '1:1', padding: 8,
  fill: 'couleur', color: '#ffffff', color2: '#f4c6a8', angle: 135, blur: 60, dim: 10,
  recenter: true, radius: 0, roundTarget: 'image',
}
const settings = useToolSettings('marges', { ...DEFAULTS })

/* ---------- boîte englobante du sujet (pixels non transparents) ---------- */
const bbox = shallowRef<MargesParams['bbox']>(null)

const client = pixelClient<MargesParams>(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'marges' }),
  processMarges,
)
const params = (): MargesParams => ({ ...settings.value, bbox: bbox.value })
const { result, original, busy, renderFull } = usePixelPreview({ client, params })

watch(original, o => {
  bbox.value = null
  if (!o || !store.current?.hasAlpha) return
  const { data, width: w, height: h } = readPixels(o)
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! > 8) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return // image entièrement transparente
  // un pixel de l'aperçu de marge, pour ne rien rogner en pleine taille
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1)
  x1 = Math.min(w, x1 + 2); y1 = Math.min(h, y1 + 2)
  bbox.value = [x0 / w, y0 / h, (x1 - x0) / w, (y1 - y0) / h]
}, { immediate: true })

/* ---------- géométrie ---------- */
const L = computed(() => {
  const s = store.current
  return s ? layout(params(), s.width, s.height) : null
})
const tooBig = computed(() => !!L.value && (L.value.W > MAX_SIDE || L.value.H > MAX_SIDE || L.value.W * L.value.H > MAX_AREA))
/** Grand côté du sujet, pour les curseurs en pixels */
const base = computed(() => (L.value ? Math.max(L.value.sw, L.value.sh) : 1000))
const marginMax = computed(() => (settings.value.unit === 'px' ? Math.max(100, Math.round(base.value)) : 100))
const canRecenter = computed(() => !!store.current?.hasAlpha && !!bbox.value)

/** En changeant d'unité, on garde des marges de même taille */
function setUnit(u: unknown) {
  const st = settings.value
  if (!u || u === st.unit) return
  const k = u === 'px' ? base.value / 100 : 100 / base.value
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    st[side] = u === 'px' ? Math.round(st[side] * k) : Math.round(st[side] * k * 2) / 2
  }
  st.unit = u as 'px' | 'pct'
}

/* ---------- actions ---------- */
const swatches = ['#ffffff', '#000000', '#f4efe6', '#e7e9ec', '#1f2a44', '#f4c6a8']
const resetAll = () => { settings.value = { ...DEFAULTS } }

async function useSample() {
  await store.importFile(await sampleFile(drawSampleCutout(), 'exemple-tasse.png'))
  settings.value.mode = 'format'
  settings.value.fill = 'degrade'
  settings.value.color = '#fde8b0'
  settings.value.radius = 18
  settings.value.roundTarget = 'resultat'
}

/* ---------- export ---------- */
const format = computed(() => keepFormat(store.current?.blob.type, needsAlpha(settings.value as MargesParams)))
const filename = computed(() => `${baseName(store.current?.name ?? 'image')}-marges.${format.value.ext}`)
const renderFinal = () => renderFull(format.value.type, format.value.quality)

/* ---------- formats et résumés ---------- */
const marginFmt = (v: number) => (settings.value.unit === 'px' ? `${Math.round(v)} px` : `${String(v).replace('.', ',')} %`)
const pct = (v: number) => `${v} %`
const deg = (v: number) => `${v}°`
const fillLabels: Record<Fill, string> = { transparent: 'Transparent', couleur: 'Couleur', degrade: 'Dégradé', flou: 'Image floutée' }
const sizeSummary = computed(() => (settings.value.mode === 'format' ? `Format ${settings.value.ratio}` : (L.value ? `${L.value.W} × ${L.value.H}` : '')))
const ratioLabel = (r: string) => r.replace(':', ' : ')
</script>

<template>
  <ToolLayout :tool="tool" :open-sections="['taille', 'fond']">
    <template #controls>
      <ToolSection value="taille" title="Marges" :summary="sizeSummary">
        <ToggleGroup
          :model-value="settings.mode"
          type="single"
          variant="outline"
          class="w-full"
          aria-label="Façon d'agrandir"
          @update:model-value="v => { if (v) settings.mode = v as 'marges' | 'format' }"
        >
          <ToggleGroupItem value="marges" class="flex-1">Marges</ToggleGroupItem>
          <ToggleGroupItem value="format" class="flex-1">Format cible</ToggleGroupItem>
        </ToggleGroup>

        <template v-if="settings.mode === 'marges'">
          <div class="flex items-center gap-2">
            <ToggleGroup
              :model-value="settings.unit"
              type="single"
              variant="outline"
              size="sm"
              aria-label="Unité des marges"
              @update:model-value="setUnit"
            >
              <ToggleGroupItem value="pct">%</ToggleGroupItem>
              <ToggleGroupItem value="px">px</ToggleGroupItem>
            </ToggleGroup>
            <Button
              variant="outline"
              size="sm"
              class="ml-auto"
              :aria-pressed="settings.linked"
              :class="settings.linked && 'text-primary border-primary/50'"
              @click="settings.linked = !settings.linked"
            >
              <Link2 v-if="settings.linked" /><Link2Off v-else />
              {{ settings.linked ? 'Uniformes' : 'Par côté' }}
            </Button>
          </div>
          <ToolSlider
            v-model="settings.top"
            :label="settings.linked ? 'Marge' : 'Haut'"
            :min="0"
            :max="marginMax"
            :step="settings.unit === 'px' ? 1 : 0.5"
            :format="marginFmt"
          />
          <template v-if="!settings.linked">
            <ToolSlider v-model="settings.right" label="Droite" :min="0" :max="marginMax" :step="settings.unit === 'px' ? 1 : 0.5" :format="marginFmt" />
            <ToolSlider v-model="settings.bottom" label="Bas" :min="0" :max="marginMax" :step="settings.unit === 'px' ? 1 : 0.5" :format="marginFmt" />
            <ToolSlider v-model="settings.left" label="Gauche" :min="0" :max="marginMax" :step="settings.unit === 'px' ? 1 : 0.5" :format="marginFmt" />
          </template>
          <p v-if="settings.unit === 'pct'" class="m-0 text-xs text-muted-foreground">
            En pourcentage du grand côté de l'image : la même valeur donne des marges égales sur les quatre côtés.
          </p>
        </template>

        <template v-else>
          <div class="grid grid-cols-3 gap-2">
            <Button
              v-for="r in RATIOS"
              :key="r"
              variant="outline"
              size="sm"
              :aria-pressed="settings.ratio === r"
              :class="settings.ratio === r && 'border-primary text-primary bg-primary/10'"
              @click="settings.ratio = r"
            >{{ ratioLabel(r) }}</Button>
          </div>
          <ToolSlider v-model="settings.padding" label="Marge minimale" :min="0" :max="50" :format="pct" />
          <p class="m-0 text-xs text-muted-foreground">L'image est centrée dans le format choisi.</p>
        </template>

        <div v-if="canRecenter" class="flex items-start justify-between gap-3 pt-1">
          <div class="flex flex-col gap-0.5">
            <Label for="marges-recentrer" class="text-[13px] font-normal">Recentrer le sujet</Label>
            <span class="text-xs text-muted-foreground">
              Ignore les bords transparents : les marges partent du sujet lui-même.
            </span>
          </div>
          <Switch id="marges-recentrer" v-model="settings.recenter" />
        </div>
        <p v-if="tooBig" class="m-0 text-xs text-destructive">
          Trop grand pour un navigateur : {{ MAX_SIDE }} px au plus par côté et {{ MAX_AREA / 1_000_000 }} millions de pixels en tout.
        </p>
      </ToolSection>

      <ToolSection value="fond" title="Fond" :summary="fillLabels[settings.fill]">
        <ToggleGroup
          :model-value="settings.fill"
          type="single"
          variant="outline"
          class="w-full flex-wrap"
          aria-label="Remplissage du fond"
          @update:model-value="v => { if (v) settings.fill = v as Fill }"
        >
          <ToggleGroupItem value="transparent" class="flex-1">Aucun</ToggleGroupItem>
          <ToggleGroupItem value="couleur" class="flex-1">Uni</ToggleGroupItem>
          <ToggleGroupItem value="degrade" class="flex-1">Dégradé</ToggleGroupItem>
          <ToggleGroupItem value="flou" class="flex-1">Flou</ToggleGroupItem>
        </ToggleGroup>

        <template v-if="settings.fill === 'couleur' || settings.fill === 'degrade'">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-[13px] w-full">{{ settings.fill === 'degrade' ? 'Première couleur' : 'Couleur' }}</span>
            <button
              v-for="c in swatches"
              :key="c"
              type="button"
              :aria-label="`Couleur ${c}`"
              :aria-pressed="settings.color === c"
              :class="cn(
                'size-7 rounded-md border shadow-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                settings.color === c && 'ring-2 ring-primary ring-offset-2 ring-offset-card',
              )"
              :style="{ background: c }"
              @click="settings.color = c"
            />
            <input
              v-model="settings.color"
              type="color"
              aria-label="Autre couleur"
              class="size-7 rounded-md border cursor-pointer bg-transparent p-0.5"
            />
          </div>
          <template v-if="settings.fill === 'degrade'">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[13px]">Seconde couleur</span>
              <input
                v-model="settings.color2"
                type="color"
                aria-label="Seconde couleur du dégradé"
                class="h-7 w-14 rounded-md border cursor-pointer bg-transparent p-0.5"
              />
            </div>
            <ToolSlider v-model="settings.angle" label="Direction" :min="0" :max="360" :step="5" :format="deg" />
          </template>
        </template>

        <template v-if="settings.fill === 'flou'">
          <ToolSlider v-model="settings.blur" label="Flou" :min="0" :max="100" />
          <ToolSlider v-model="settings.dim" label="Assombrir" :min="0" :max="80" :format="pct" />
          <p class="m-0 text-xs text-muted-foreground">
            L'image elle-même, agrandie et floutée, remplit le fond : idéal pour passer une photo en carré.
          </p>
        </template>
        <p v-if="settings.fill === 'transparent' && format.type === 'image/png' && store.current?.blob.type === 'image/jpeg'" class="m-0 text-xs text-muted-foreground">
          Les marges transparentes imposent le format PNG.
        </p>
      </ToolSection>

      <ToolSection value="coins" title="Coins arrondis" :summary="settings.radius ? pct(settings.radius) : 'Aucun'">
        <ToolSlider v-model="settings.radius" label="Arrondi" :min="0" :max="100" :format="pct" />
        <ToggleGroup
          :model-value="settings.roundTarget"
          type="single"
          variant="outline"
          class="w-full"
          aria-label="Ce qu'on arrondit"
          @update:model-value="v => { if (v) settings.roundTarget = v as 'image' | 'resultat' }"
        >
          <ToggleGroupItem value="image" class="flex-1">L'image</ToggleGroupItem>
          <ToggleGroupItem value="resultat" class="flex-1">Tout le résultat</ToggleGroupItem>
        </ToggleGroup>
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
        :disabled="!original || tooBig"
        :download-label="`Télécharger le ${format.label}`"
      />
    </template>

    <template #stage>
      <PixelStage
        class="marges-damier p-6 sm:p-8"
        :result="result"
        :original="original"
        :busy="busy"
        :compare="false"
        :shadow="!needsAlpha(settings as MargesParams)"
      >
        <template #status>
          <span v-if="L">{{ store.current?.width }} × {{ store.current?.height }} → {{ L.W }} × {{ L.H }} px</span>
          <span>{{ format.label }}</span>
        </template>
      </PixelStage>
    </template>

    <template #empty>
      <Button variant="outline" @click="useSample"><Sparkles /> Essayer avec l'exemple</Button>
    </template>
  </ToolLayout>
</template>
