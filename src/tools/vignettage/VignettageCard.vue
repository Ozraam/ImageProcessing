<!-- Vignette de la carte d'accueil : un tirage aux bords assombris et granuleux -->
<script setup lang="ts">
import './vignettage.css'
</script>

<template>
  <div class="vignettage-chambre grid place-items-center">
    <div class="relative w-[150px] h-[94px] rounded-[2px] overflow-hidden shadow-[0_6px_16px_rgba(0,0,0,.5)] bg-[linear-gradient(180deg,#7d97b0_0%,#d8ceb0_50%,#72844f_51%,#3f4c2b_100%)] [filter:sepia(.3)]">
      <span class="absolute left-[58%] top-[18%] size-5 rounded-full bg-[#fff3d6]" />
      <span class="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(20,10,5,.85)_100%)]" />
      <svg class="absolute inset-0 size-full opacity-40 mix-blend-overlay" aria-hidden="true">
        <filter id="vignettage-grain"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="1" seed="3" /></filter>
        <rect width="100%" height="100%" filter="url(#vignettage-grain)" />
      </svg>
    </div>
  </div>
</template>
