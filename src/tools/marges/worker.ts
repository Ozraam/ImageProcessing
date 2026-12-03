/** Web Worker de Marges & fond : le fond flou de grandes images ne fige pas la page. */
import { servePixelTasks } from '@/lib/pixel-task'
import { processMarges } from './render'

servePixelTasks(processMarges)
