<!-- Vignette de la carte d'accueil : la même icône en plusieurs tailles, du favicon à l'écran d'accueil -->
<script setup lang="ts">
import './icones.css'
</script>

<template>
  <div class="icones-grille grid place-items-center">
    <div class="flex items-end gap-3">
      <span
        v-for="s in [16, 28, 44, 64]"
        :key="s"
        class="grid place-items-center bg-primary text-primary-foreground shadow-[0_4px_10px_rgba(0,0,0,.18)] font-display font-extrabold"
        :style="{ width: `${s}px`, height: `${s}px`, borderRadius: `${s * 0.22}px`, fontSize: `${s * 0.55}px` }"
      >A</span>
    </div>
  </div>
</template>
