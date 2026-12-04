<script setup lang="ts">
import { Check, Copy, FileDown, Sparkles, Undo2, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import ToolLayout from '@/components/tool/ToolLayout.vue'
import ToolSection from '@/components/tool/ToolSection.vue'
import ToolSlider from '@/components/tool/ToolSlider.vue'
import ToolColor from '@/components/tool/ToolColor.vue'
import ToolStage from '@/components/tool/ToolStage.vue'
import ToolExport from '@/components/tool/ToolExport.vue'
import { useToolSettings } from '@/composables/useToolSettings'
import { baseName, downloadBlob } from '@/lib/image'
import { drawSampleCutout, sampleFile } from '@/lib/samples'
import { useImageStore } from '@/stores/image'
import tool from './tool'
import { ICONS, buildZip, faviconIco, htmlSnippet, renderAll, trimTransparent, type IconesParams } from './render'
import './icones.css'

const store = useImageStore()

const DEFAULTS: IconesParams = {
  name: 'Mon site', bg: 'transparent', color: '#0f766e', margin: 6, radius: 0, fit: 'contain', trim: true,
}
const settings = useToolSettings('icones', { ...DEFAULTS })

/* ---------- source réduite (les icônes ne dépassent pas 512 px) ---------- */
const decoded = shallowRef<ImageBitmap | null>(null)
/** La même sans ses bords transparents (null si elle n'en a pas) */
const trimmed = shallowRef<HTMLCanvasElement | null>(null)
const src = computed(() => (settings.value.trim && trimmed.value) || decoded.value)
let srcToken = 0
watch(() => store.current?.id, async () => {
  const s = store.current, t = ++srcToken
  decoded.value?.close()
  decoded.value = null
  trimmed.value = null
  if (!s) return
  const k = Math.min(1, 1024 / Math.max(s.width, s.height))
  try {
    const b = await createImageBitmap(s.blob, { resizeWidth: Math.round(s.width * k), resizeHeight: Math.round(s.height * k), resizeQuality: 'high' })
    if (t !== srcToken) { b.close(); return }
    trimmed.value = s.hasAlpha ? trimTransparent(b) : null
    decoded.value = b
  } catch {
    toast.error('Impossible de lire cette image.')
  }
}, { immediate: true })

/* ---------- aperçus : une URL par fichier ---------- */
const urls = shallowRef<Record<string, string>>({})
const busy = shallowRef(false)
function setUrls(next: Record<string, string>) {
  for (const u of Object.values(urls.value)) URL.revokeObjectURL(u)
  urls.value = next
}
let timer = 0
let renderToken = 0
watch([src, () => JSON.stringify(settings.value)], () => {
  clearTimeout(timer)
  timer = window.setTimeout(async () => {
    const s = src.value, t = ++renderToken
    if (!s) { setUrls({}); return }
    busy.value = true
    try {
      const pngs = await renderAll(s, { ...settings.value })
      if (t !== renderToken) return
      setUrls(Object.fromEntries([...pngs].map(([n, b]) => [n, URL.createObjectURL(b)])))
    } finally {
      if (t === renderToken) busy.value = false
    }
  }, 80)
}, { immediate: true })
onBeforeUnmount(() => {
  clearTimeout(timer)
  srcToken++
  renderToken++
  setUrls({})
  decoded.value?.close()
})

/* ---------- actions ---------- */
const resetAll = () => { settings.value = { ...DEFAULTS, name: settings.value.name } }
async function useSample() {
  await store.importFile(await sampleFile(drawSampleCutout(), 'exemple-tasse.png'))
  settings.value.bg = 'couleur'
  settings.value.color = '#fde8b0'
  settings.value.radius = 22
  settings.value.name = 'Le Café'
}

const snippet = computed(() => htmlSnippet(settings.value))
const copied = shallowRef(false)
async function copySnippet() {
  try {
    await navigator.clipboard.writeText(snippet.value)
    copied.value = true
    setTimeout(() => { copied.value = false }, 1600)
  } catch {
    toast.error('Copie impossible : sélectionnez le code à la main.')
  }
}

/* ---------- export ---------- */
const slug = computed(() => {
  const n = settings.value.name.trim() || baseName(store.current?.name ?? 'site')
  return n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'site'
})
async function renderZip(): Promise<Blob> {
  if (!src.value) throw new Error('Aucune image')
  return buildZip(src.value, { ...settings.value })
}
async function downloadIco() {
  if (!src.value) return
  downloadBlob(await faviconIco(await renderAll(src.value, { ...settings.value })), 'favicon.ico')
  toast.success('favicon.ico téléchargé')
}

/* ---------- résumés ---------- */
const pct = (v: number) => `${v} %`
const swatches = ['#ffffff', '#000000', '#0f766e', '#1f5fa8', '#e4572e', '#f9d34a']
const styleSummary = computed(() => {
  const s = settings.value
  return [s.bg === 'couleur' ? 'fond uni' : 'transparent', s.radius ? 'arrondi' : ''].filter(Boolean).join(' · ')
})
</script>

<template>
  <ToolLayout :tool="tool" :open-sections="['appli', 'icone']">
    <template #controls>
      <ToolSection value="appli" title="Site ou appli" :summary="settings.name">
        <div class="flex flex-col gap-1.5">
          <Label for="ic-nom" class="text-[13px] font-normal">Nom (onglet, écran d'accueil, manifeste)</Label>
          <Input id="ic-nom" v-model="settings.name" maxlength="45" />
        </div>
      </ToolSection>

      <ToolSection value="icone" title="Icône" :summary="styleSummary">
        <ToggleGroup
          :model-value="settings.bg"
          type="single"
          variant="outline"
          class="w-full"
          aria-label="Fond de l'icône"
          @update:model-value="v => { if (v) settings.bg = v as IconesParams['bg'] }"
        >
          <ToggleGroupItem value="transparent" class="flex-1">Transparent</ToggleGroupItem>
          <ToggleGroupItem value="couleur" class="flex-1">Fond uni</ToggleGroupItem>
        </ToggleGroup>
        <ToolColor v-if="settings.bg === 'couleur'" v-model="settings.color" label="Couleur du fond" :swatches="swatches" />
        <ToggleGroup
          :model-value="settings.fit"
          type="single"
          variant="outline"
          class="w-full"
          aria-label="Cadrage de l'image"
          @update:model-value="v => { if (v) settings.fit = v as IconesParams['fit'] }"
        >
          <ToggleGroupItem value="contain" class="flex-1">Image entière</ToggleGroupItem>
          <ToggleGroupItem value="cover" class="flex-1">Remplir le carré</ToggleGroupItem>
        </ToggleGroup>
        <div v-if="trimmed" class="flex items-center justify-between gap-3">
          <Label for="ic-trim" class="text-[13px] font-normal">Retirer les bords transparents</Label>
          <Switch id="ic-trim" v-model="settings.trim" />
        </div>
        <ToolSlider v-model="settings.margin" label="Marge" :min="0" :max="30" :format="pct" />
        <ToolSlider v-model="settings.radius" label="Coins arrondis" :min="0" :max="50" :format="pct" />
        <p class="m-0 text-xs text-muted-foreground">
          L'icône Apple est toujours opaque et carrée (iOS arrondit lui-même ses coins). L'icône « maskable »
          d'Android garde le sujet dans le cercle de sécurité, quelle que soit la forme choisie par le téléphone.
        </p>
      </ToolSection>
    </template>

    <template #export>
      <Button variant="ghost" class="w-full" @click="resetAll">
        <Undo2 /> Réglages par défaut
      </Button>
      <Button variant="outline" class="w-full" :disabled="!src" @click="downloadIco">
        <FileDown /> favicon.ico seul
      </Button>
      <ToolExport
        :tool="tool"
        :filename="`${slug}-icones.zip`"
        :render="renderZip"
        :disabled="!src"
        :continuable="false"
        download-label="Télécharger le ZIP"
      />
    </template>

    <template #stage>
      <ToolStage class="icones-grille p-4 sm:p-6 place-items-stretch" :busy="busy">
        <div class="flex flex-col gap-5 w-full">
          <!-- onglet de navigateur -->
          <figure class="m-0 flex flex-col gap-1.5">
            <figcaption class="text-xs text-muted-foreground font-medium">Dans un onglet</figcaption>
            <div class="rounded-lg overflow-hidden border bg-[#dfe3e8] dark:bg-[#2a2f36] shadow-xs">
              <div class="flex items-end gap-1 px-2 pt-2">
                <div class="flex items-center gap-2 bg-white dark:bg-[#3a4049] rounded-t-lg px-3 h-9 w-[230px] max-w-full text-[13px] text-[#1b2420] dark:text-[#e4ebe7]">
                  <img v-if="urls['favicon-32x32.png']" :src="urls['favicon-32x32.png']" alt="" class="size-4 shrink-0" />
                  <span class="truncate flex-1">{{ settings.name || 'Mon site' }}</span>
                  <X class="size-3.5 opacity-60" />
                </div>
                <div class="flex items-center gap-2 px-3 h-8 text-[13px] text-[#56645c] dark:text-[#9aa9a1]">
                  <span class="size-4 rounded-full bg-black/10 dark:bg-white/10" /> Nouvel onglet
                </div>
              </div>
              <div class="bg-white dark:bg-[#3a4049] h-9 px-3 flex items-center">
                <span class="h-6 flex-1 rounded-full bg-[#eef0f2] dark:bg-[#2a2f36] px-3 text-[12px] leading-6 text-[#56645c] dark:text-[#9aa9a1] truncate">{{ slug }}.fr</span>
              </div>
            </div>
          </figure>

          <!-- écran d'accueil -->
          <figure class="m-0 flex flex-col gap-1.5">
            <figcaption class="text-xs text-muted-foreground font-medium">Sur un écran d'accueil</figcaption>
            <div class="rounded-xl p-5 flex flex-wrap gap-6 justify-center bg-[linear-gradient(140deg,#30475e,#6b8f8a_55%,#d6b48c)]">
              <div v-for="(app, i) in [{ f: 'apple-touch-icon.png', r: '22%', label: 'iPhone' }, { f: 'icon-maskable-512.png', r: '50%', label: 'Android' }]" :key="i" class="flex flex-col items-center gap-1.5 w-[84px]">
                <img
                  v-if="urls[app.f]"
                  :src="urls[app.f]"
                  :alt="`Icône sur ${app.label}`"
                  class="size-[60px] shadow-[0_4px_10px_rgba(0,0,0,.3)]"
                  :style="{ borderRadius: app.r }"
                />
                <span class="text-[11px] text-white text-center leading-tight truncate w-full [text-shadow:0_1px_2px_rgba(0,0,0,.6)]">{{ settings.name || 'Mon site' }}</span>
                <span class="text-[10px] text-white/70">{{ app.label }}</span>
              </div>
            </div>
          </figure>

          <!-- fichiers -->
          <figure class="m-0 flex flex-col gap-1.5">
            <figcaption class="text-xs text-muted-foreground font-medium">Fichiers du ZIP (avec favicon.ico : 16, 32 et 48 px)</figcaption>
            <div class="flex flex-wrap gap-3 items-end">
              <div v-for="f in ICONS" :key="f.name" class="flex flex-col items-center gap-1 rounded-lg bg-card/80 border p-2.5" :title="f.label">
                <img
                  v-if="urls[f.name]"
                  :src="urls[f.name]"
                  :alt="f.label"
                  class="stage-checker"
                  :style="{
                    width: `${f.size <= 48 ? f.size * 2 : Math.min(f.size, 96)}px`,
                    height: `${f.size <= 48 ? f.size * 2 : Math.min(f.size, 96)}px`,
                    imageRendering: f.size <= 48 ? 'pixelated' : 'auto',
                    borderRadius: f.kind === 'maskable' ? '50%' : '0',
                  }"
                />
                <span class="font-mono text-[11px] text-muted-foreground">{{ f.size }} px</span>
                <span class="text-[11px] max-w-[110px] text-center leading-tight">{{ f.label }}</span>
              </div>
            </div>
          </figure>

          <!-- code -->
          <figure class="m-0 flex flex-col gap-1.5">
            <figcaption class="flex items-center gap-2 text-xs text-muted-foreground font-medium">
              À copier dans le &lt;head&gt; de vos pages (aussi dans le ZIP)
              <Button variant="outline" size="sm" class="ml-auto h-7" @click="copySnippet">
                <Check v-if="copied" /><Copy v-else /> {{ copied ? 'Copié' : 'Copier' }}
              </Button>
            </figcaption>
            <pre class="m-0 rounded-lg bg-card border p-3 text-[12px] font-mono overflow-x-auto whitespace-pre">{{ snippet }}</pre>
          </figure>
        </div>
      </ToolStage>
    </template>

    <template #empty>
      <Button variant="outline" @click="useSample"><Sparkles /> Essayer avec l'exemple</Button>
    </template>
  </ToolLayout>
</template>
