/** Web Worker de la Gomme magique : remplissage et adoucissement hors de la page. */
import { servePixelTasks } from '@/lib/pixel-task'
import { processGomme } from './render'

servePixelTasks(processGomme)
