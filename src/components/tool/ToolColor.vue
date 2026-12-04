<script setup lang="ts">
import { cn } from '@/lib/utils'

/** Choix d'une couleur : quelques nuances proposées, plus le sélecteur du navigateur. */
withDefaults(defineProps<{
  label: string
  swatches?: string[]
}>(), { swatches: () => [] })

const model = defineModel<string>({ required: true })
</script>

<template>
  <div class="flex items-center gap-2 flex-wrap" role="group" :aria-label="label">
    <span class="text-[13px] w-full">{{ label }}</span>
    <button
      v-for="c in swatches"
      :key="c"
      type="button"
      :aria-label="`Couleur ${c}`"
      :aria-pressed="model.toLowerCase() === c.toLowerCase()"
      :class="cn(
        'size-7 rounded-md border shadow-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        model.toLowerCase() === c.toLowerCase() && 'ring-2 ring-primary ring-offset-2 ring-offset-card',
      )"
      :style="{ background: c }"
      @click="model = c"
    />
    <input
      v-model="model"
      type="color"
      :aria-label="`${label} : autre couleur`"
      class="size-7 rounded-md border cursor-pointer bg-transparent p-0.5"
    />
  </div>
</template>
