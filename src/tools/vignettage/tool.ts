import { Aperture } from 'lucide-vue-next'
import { defineTool } from '../types'

export default defineTool({
  id: 'vignettage',
  name: 'Vignettage & grain',
  description: 'Un rendu argentique : bords assombris ou éclaircis, et grain de pellicule réglable.',
  icon: Aperture,
  accent: { light: '#8a5a2b', dark: '#e0b07a' },
  order: 8,
  component: () => import('./Vignettage.vue'),
  card: () => import('./VignettageCard.vue'),
})
