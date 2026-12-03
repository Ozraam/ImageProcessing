/** Web Worker de Filtres : le calcul pixel par pixel ne fige pas la page. */
import { servePixelTasks } from '@/lib/pixel-task'
import { processFiltres } from './render'

servePixelTasks(processFiltres)
