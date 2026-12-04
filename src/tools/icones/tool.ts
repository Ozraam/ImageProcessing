import { AppWindow } from 'lucide-vue-next'
import { defineTool } from '../types'

export default defineTool({
  id: 'icones',
  name: 'Favicon & icônes',
  description: "Toutes les icônes d'un site ou d'une appli en un ZIP : favicon.ico, Apple, Android, PWA, avec le code à copier.",
  icon: AppWindow,
  accent: { light: '#0f766e', dark: '#5eead4' },
  order: 13,
  component: () => import('./Icones.vue'),
  card: () => import('./IconesCard.vue'),
})
