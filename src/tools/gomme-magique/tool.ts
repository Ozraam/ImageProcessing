import { Eraser } from 'lucide-vue-next'
import { defineTool } from '../types'

export default defineTool({
  id: 'gomme-magique',
  name: 'Gomme magique',
  description: "Un clic sur une couleur de fond la rend transparente : un détourage rapide, sans IA, pour les fonds unis.",
  icon: Eraser,
  accent: { light: '#7a3fb0', dark: '#c49af0' },
  order: 9,
  component: () => import('./GommeMagique.vue'),
  card: () => import('./GommeCard.vue'),
})
