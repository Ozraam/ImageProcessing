<!-- Vignette de la carte d'accueil : une photo terne à gauche, corrigée à droite -->
<script setup lang="ts">
import './reglages.css'
</script>

<template>
  <div class="reglages-gris grid place-items-center">
    <div class="relative w-[150px] h-[94px] rounded-[3px] overflow-hidden shadow-[0_6px_16px_rgba(0,0,0,.3)]">
      <div class="reglages-paysage absolute inset-0" />
      <div class="reglages-paysage absolute inset-y-0 left-0 w-1/2 [filter:contrast(.6)_saturate(.45)_brightness(1.08)]" />
      <span class="absolute left-[40%] top-[22%] size-5 rounded-full bg-[#f7dc8c]/90" />
      <span class="absolute inset-y-0 left-1/2 w-0.5 -ml-px bg-white" />
      <span class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-5 rounded-full bg-white shadow grid place-items-center">
        <span class="size-2 rounded-full bg-primary" />
      </span>
    </div>
  </div>
</template>
