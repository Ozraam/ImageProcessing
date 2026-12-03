<!-- Vignette de la carte d'accueil : un objet détouré posé au centre d'un fond, marges en pointillé -->
<script setup lang="ts">
import './marges.css'
</script>

<template>
  <div class="marges-damier grid place-items-center">
    <div class="relative size-[96px] rounded-[10px] shadow-[0_6px_16px_rgba(0,0,0,.2)] bg-[linear-gradient(135deg,#fde8b0,#f4b6a0)] grid place-items-center">
      <span class="absolute inset-[14px] border border-dashed border-primary/70 rounded-[4px]" />
      <span class="w-[34px] h-[40px] rounded-b-[16px] rounded-t-[4px] bg-[#c4553a] shadow-[0_4px_8px_rgba(0,0,0,.25)]" />
    </div>
  </div>
</template>
