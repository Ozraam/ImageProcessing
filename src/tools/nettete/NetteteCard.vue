<!-- Vignette de la carte d'accueil : un sujet net au centre, l'arrière-plan flou -->
<script setup lang="ts">
import './nettete.css'
</script>

<template>
  <div class="nettete-mire grid place-items-center">
    <div class="relative w-[150px] h-[94px] rounded-[3px] overflow-hidden shadow-[0_6px_16px_rgba(0,0,0,.4)] bg-[#a9c7e0]">
      <div class="absolute -inset-3 blur-[3px] bg-[linear-gradient(180deg,#a9c7e0_0%,#e7e0c2_50%,#6d9150_51%,#41612f_100%)]">
        <span class="absolute left-3 top-6 size-7 rounded-full bg-[#4f7a3e]" />
        <span class="absolute right-4 top-8 size-9 rounded-full bg-[#557f42]" />
      </div>
      <span class="absolute left-1/2 top-[30px] -translate-x-1/2 w-[26px] h-[50px] rounded-t-full bg-[#c4553a] shadow-[0_0_0_2px_#fff3]" />
      <span class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-[70px] rounded-full border-2 border-dashed border-white/80" />
    </div>
  </div>
</template>
