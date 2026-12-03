import { SlidersHorizontal } from 'lucide-vue-next'
import { defineTool } from '../types'

export default defineTool({
  id: 'reglages',
  name: 'Réglages',
  description: "Corrige l'exposition et les couleurs : luminosité, contraste, ombres, température, niveaux.",
  icon: SlidersHorizontal,
  accent: { light: '#0e7480', dark: '#5ccbd3' },
  order: 5,
  component: () => import('./Reglages.vue'),
  card: () => import('./ReglagesCard.vue'),
})
