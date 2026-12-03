import { Focus } from 'lucide-vue-next'
import { defineTool } from '../types'

export default defineTool({
  id: 'nettete',
  name: 'Netteté & flou',
  description: "Accentue les détails, floute toute l'image ou seulement l'arrière-plan autour du sujet.",
  icon: Focus,
  accent: { light: '#3d6b12', dark: '#a6d46a' },
  order: 7,
  component: () => import('./Nettete.vue'),
  card: () => import('./NetteteCard.vue'),
})
