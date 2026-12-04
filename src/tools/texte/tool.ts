import { Type } from 'lucide-vue-next'
import { defineTool } from '../types'

export default defineTool({
  id: 'texte',
  name: 'Texte & filigrane',
  description: "Ajoute un titre déplaçable, un filigrane répété en diagonale ou votre logo dans un coin.",
  icon: Type,
  accent: { light: '#1f5fa8', dark: '#7fb2ec' },
  order: 12,
  component: () => import('./Texte.vue'),
  card: () => import('./TexteCard.vue'),
})
