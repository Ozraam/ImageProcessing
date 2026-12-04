<!-- Vignette de la carte d'accueil : un histogramme RVB et une pipette -->
<script setup lang="ts">
import { Pipette } from 'lucide-vue-next'
import './inspecter.css'
</script>

<template>
  <div class="inspecter-table grid place-items-center">
    <div class="relative w-[150px] h-[92px] rounded-[6px] bg-card shadow-[0_6px_16px_rgba(0,0,0,.2)] p-2.5">
      <svg viewBox="0 0 100 50" class="size-full" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 50 C15 45 20 10 35 22 S60 48 70 30 S90 8 100 40 L100 50Z" fill="#ef4444" opacity=".45" />
        <path d="M0 50 C12 30 28 35 40 15 S65 40 78 25 S95 35 100 45 L100 50Z" fill="#22c55e" opacity=".45" />
        <path d="M0 50 C20 48 30 25 50 30 S70 5 85 20 S98 45 100 48 L100 50Z" fill="#3b82f6" opacity=".45" />
      </svg>
      <span class="absolute -right-3 -top-3 size-9 rounded-full bg-primary text-primary-foreground grid place-items-center shadow-md"><Pipette class="size-4.5" /></span>
    </div>
  </div>
</template>
