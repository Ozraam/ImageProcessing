<!-- Vignette de la carte d'accueil : une tasse dont le fond s'efface sous la gomme -->
<script setup lang="ts">
import './gomme.css'
</script>

<template>
  <div class="gomme-damier grid place-items-center">
    <div class="relative w-[150px] h-[100px]">
      <span class="absolute inset-y-0 left-0 w-1/2 rounded-l-[6px] bg-[#b9d5e1]" />
      <span class="absolute left-1/2 top-0 bottom-0 border-l-2 border-dashed border-primary/80" />
      <span class="absolute left-[48px] top-[26px] w-[54px] h-[50px] rounded-b-[22px] rounded-t-[4px] bg-[#d9603f] shadow-[0_4px_8px_rgba(0,0,0,.2)]" />
      <span class="absolute left-[96px] top-[34px] size-[22px] rounded-full border-[6px] border-[#c4553a]" />
      <span class="absolute right-[8px] -top-[6px] size-9 rounded-full bg-primary text-primary-foreground grid place-items-center shadow-md">
        <svg viewBox="0 0 24 24" class="size-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" /><path d="M22 21H7" /><path d="m5 11 9 9" /></svg>
      </span>
    </div>
  </div>
</template>
