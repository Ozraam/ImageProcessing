import { Sticker } from 'lucide-vue-next'
import { defineTool } from '../types'

export default defineTool({
  id: 'autocollant',
  name: 'Autocollant',
  description: "Transforme un PNG détouré en sticker : contour épais, reflet vinyle, ombre et coin qui se décolle.",
  icon: Sticker,
  accent: { light: '#c2410c', dark: '#fb9a5b' },
  order: 11,
  component: () => import('./Autocollant.vue'),
  card: () => import('./AutocollantCard.vue'),
})
