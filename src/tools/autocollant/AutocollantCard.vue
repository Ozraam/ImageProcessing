<!-- Vignette de la carte d'accueil : un sticker bordé de blanc dont un coin se décolle -->
<script setup lang="ts">
import './autocollant.css'
</script>

<template>
  <div class="autocollant-planche grid place-items-center">
    <div class="relative size-[104px] rotate-[-6deg]">
      <span class="absolute inset-0 rounded-[34px] bg-white shadow-[0_6px_14px_rgba(0,0,0,.25)] [clip-path:polygon(0_0,100%_0,100%_68%,68%_100%,0_100%)]" />
      <span class="absolute inset-[14px] rounded-[22px] bg-[linear-gradient(135deg,#fb9a5b,#c2410c)] [clip-path:polygon(0_0,100%_0,100%_62%,62%_100%,0_100%)]" />
      <span class="absolute inset-0 rounded-[34px] bg-[linear-gradient(115deg,transparent_20%,rgba(255,255,255,.55)_28%,transparent_38%)] [clip-path:polygon(0_0,100%_0,100%_68%,68%_100%,0_100%)]" />
      <span class="absolute right-[3px] bottom-[3px] size-[34px] bg-[linear-gradient(135deg,#fbfaf7,#cfcbc2)] [clip-path:polygon(100%_0,0_100%,0_0)] shadow-md" />
    </div>
  </div>
</template>
