import { Palette } from 'lucide-vue-next'
import { defineTool } from '../types'

export default defineTool({
  id: 'filtres',
  name: 'Filtres',
  description: 'Une ambiance en un clic : noir et blanc, sépia, chaud, froid, délavé, vintage… avec son intensité.',
  icon: Palette,
  accent: { light: '#b02f55', dark: '#f28fac' },
  order: 6,
  component: () => import('./Filtres.vue'),
  card: () => import('./FiltresCard.vue'),
})
