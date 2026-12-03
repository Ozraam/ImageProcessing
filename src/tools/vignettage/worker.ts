/** Web Worker de Vignettage & grain : le calcul pixel par pixel ne fige pas la page. */
import { servePixelTasks } from '@/lib/pixel-task'
import { processVignettage } from './render'

servePixelTasks(processVignettage)
