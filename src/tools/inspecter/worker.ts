/** Web Worker de Pipette & histogramme : statistiques sur l'image pleine taille. */
import { serveTasks } from '@/lib/task-worker'
import { computeStats, type StatsRequest, type Stats } from './stats'

serveTasks<StatsRequest, Stats>(async req => ({ res: await computeStats(req) }))
