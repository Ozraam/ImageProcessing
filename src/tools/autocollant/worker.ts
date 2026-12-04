/** Web Worker de l'Autocollant : champs de distance et ombre hors de la page. */
import { servePixelTasks } from '@/lib/pixel-task'
import { processAutocollant } from './render'

servePixelTasks(processAutocollant)
