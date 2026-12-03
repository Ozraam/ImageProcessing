<!-- Vignette de la carte d'accueil : la même photo sous trois filtres -->
<script setup lang="ts">
import './filtres.css'
</script>

<template>
  <div class="filtres-planche grid place-items-center">
    <div class="flex gap-2">
      <div class="filtres-paysage w-[50px] h-[64px] rounded-[2px] [filter:grayscale(1)_contrast(1.15)]" />
      <div class="filtres-paysage w-[50px] h-[64px] rounded-[2px] [filter:sepia(.9)] ring-2 ring-primary ring-offset-2 ring-offset-[#2a2422]" />
      <div class="filtres-paysage w-[50px] h-[64px] rounded-[2px] [filter:saturate(1.5)_hue-rotate(-12deg)]" />
    </div>
  </div>
</template>
