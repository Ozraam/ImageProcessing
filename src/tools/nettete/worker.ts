/** Web Worker de Netteté & flou : les flous de grandes images ne figent pas la page. */
import { servePixelTasks } from '@/lib/pixel-task'
import { processNettete } from './render'

servePixelTasks(processNettete)
