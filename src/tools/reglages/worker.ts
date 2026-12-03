/** Web Worker de Réglages : le calcul pixel par pixel ne fige pas la page. */
import { servePixelTasks } from '@/lib/pixel-task'
import { processReglages } from './render'

servePixelTasks(processReglages)
