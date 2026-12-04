<!-- Vignette de la carte d'accueil : une photo avec un titre et un filigrane en diagonale -->
<script setup lang="ts">
import './texte.css'
</script>

<template>
  <div class="texte-table grid place-items-center">
    <div class="relative w-[150px] h-[100px] rounded-[3px] overflow-hidden shadow-[0_6px_16px_rgba(0,0,0,.25)] bg-[linear-gradient(180deg,#9fb8cf_0%,#e6dcc3_55%,#7d9160_56%,#4d5f35_100%)]">
      <div class="absolute inset-[-40%] rotate-[-28deg] flex flex-col justify-center gap-2 text-white/35 font-mono text-[9px] tracking-widest leading-none">
        <span v-for="i in 7" :key="i" class="whitespace-nowrap" :class="{ 'pl-6': i % 2 }">© ATELIER © ATELIER © ATELIER © ATELIER</span>
      </div>
      <span class="absolute inset-x-0 top-[22px] text-center font-display font-extrabold text-[22px] text-white [text-shadow:0_2px_6px_rgba(0,0,0,.45)]">Bonjour</span>
      <span class="absolute right-1.5 bottom-1.5 size-4 rounded-full bg-primary border-2 border-white" />
    </div>
  </div>
</template>
