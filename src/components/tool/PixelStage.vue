<script setup lang="ts">
import { Eye } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import ToolStage from './ToolStage.vue'

/**
 * Aperçu des outils « pixel » (avec `usePixelPreview`) : affiche le résultat
 * dans un canvas et, en option, l'original tant qu'on maintient « Avant ».
 * Le slot #overlay se superpose exactement à l'image (poignées, zones…).
 */
const props = withDefaults(defineProps<{
  result: ImageBitmap | null
  original: ImageBitmap | null
  busy?: boolean
  /** Motif de la zone d'aperçu (classe propre à l'outil) */
  class?: string
  /** Bouton « Avant » maintenu pour voir l'original */
  compare?: boolean
  /** Ombre portée sous l'aperçu (à retirer quand le résultat a des bords transparents) */
  shadow?: boolean
  label?: string
}>(), { compare: true, shadow: true, label: "Aperçu du résultat" })

const view = ref<HTMLCanvasElement | null>(null)
const comparing = ref(false)
const shown = computed(() => (comparing.value ? props.original : props.result ?? props.original))

function draw() {
  const cv = view.value, bmp = shown.value
  if (!cv || !bmp) return
  if (cv.width !== bmp.width) cv.width = bmp.width
  if (cv.height !== bmp.height) cv.height = bmp.height
  const x = cv.getContext('2d')!
  x.clearRect(0, 0, cv.width, cv.height)
  x.drawImage(bmp, 0, 0)
}
watch([view, shown], draw, { flush: 'post' })

const hold = () => { comparing.value = true }
const release = () => { comparing.value = false }
function onKey(e: KeyboardEvent, down: boolean) {
  if (e.key !== ' ' && e.key !== 'Enter') return
  e.preventDefault()
  comparing.value = down
}
</script>

<template>
  <ToolStage :class="props.class" :busy="busy">
    <div class="relative max-w-full">
      <canvas
        ref="view"
        width="10"
        height="10"
        :aria-label="comparing ? 'Image originale' : label"
        class="block max-w-full max-h-[70vh] w-auto h-auto transition-opacity"
        :class="[!result && !comparing && 'opacity-60', shadow && 'shadow-[0_8px_24px_rgba(0,0,0,.25)]']"
      />
      <div v-if="$slots.overlay && shown && !comparing" class="absolute inset-0">
        <slot name="overlay" />
      </div>
      <span
        v-if="comparing"
        class="absolute left-2.5 top-2.5 font-mono text-[11px] text-white bg-black/55 px-2 py-0.5 rounded-full pointer-events-none"
      >avant</span>
    </div>
    <template #status>
      <slot name="status" />
      <button
        v-if="compare"
        type="button"
        class="ml-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 select-none touch-none outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        :class="comparing ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-secondary/60'"
        :disabled="!original"
        title="Maintenir pour voir l'image d'origine"
        @pointerdown.prevent="hold"
        @pointerup="release"
        @pointerleave="release"
        @pointercancel="release"
        @keydown="onKey($event, true)"
        @keyup="onKey($event, false)"
        @blur="release"
        @contextmenu.prevent
      >
        <Eye class="size-3.5" /> Maintenir : avant
      </button>
    </template>
  </ToolStage>
</template>
