import { Pipette } from 'lucide-vue-next'
import { defineTool } from '../types'

export default defineTool({
  id: 'inspecter',
  name: 'Pipette & histogramme',
  description: "Inspecte l'image : couleur sous le curseur avec loupe, histogramme, dimensions, poids, transparence.",
  icon: Pipette,
  accent: { light: '#be123c', dark: '#fb7185' },
  order: 14,
  component: () => import('./Inspecter.vue'),
  card: () => import('./InspecterCard.vue'),
})
