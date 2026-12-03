import { Frame } from 'lucide-vue-next'
import { defineTool } from '../types'

export default defineTool({
  id: 'marges',
  name: 'Marges & fond',
  description: "Agrandit le canevas autour de l'image : marges ou format cible, fond uni, dégradé ou flou, coins arrondis.",
  icon: Frame,
  accent: { light: '#8a6a00', dark: '#e5c454' },
  order: 4,
  component: () => import('./Marges.vue'),
  card: () => import('./MargesCard.vue'),
})
