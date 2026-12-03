/**
 * Les filtres : chacun est une combinaison de réglages de l'outil Réglages
 * (voir `lib/adjust.ts`), avec parfois une courbe par canal pour le virage.
 */
import { NEUTRAL, type Adjustments } from '@/lib/adjust'

export interface FilterPreset {
  id: string
  label: string
  adjust: Partial<Adjustments>
}

export const PRESETS: FilterPreset[] = [
  { id: 'nb', label: 'Noir et blanc', adjust: { saturation: -100, contrast: 18 } },
  {
    id: 'sepia',
    label: 'Sépia',
    adjust: {
      saturation: -100,
      contrast: 8,
      curves: {
        r: [[0, 0.1], [0.5, 0.62], [1, 1]],
        g: [[0, 0.05], [0.5, 0.5], [1, 0.94]],
        b: [[0, 0.02], [0.5, 0.36], [1, 0.78]],
      },
    },
  },
  { id: 'chaud', label: 'Chaud', adjust: { temperature: 38, tint: 6, vibrance: 15 } },
  { id: 'froid', label: 'Froid', adjust: { temperature: -38, tint: -6, contrast: 6 } },
  {
    id: 'delave',
    label: 'Délavé',
    adjust: {
      contrast: -28,
      saturation: -35,
      brightness: 8,
      curves: { r: [[0, 0.12], [1, 0.96]], g: [[0, 0.12], [1, 0.96]], b: [[0, 0.14], [1, 0.96]] },
    },
  },
  { id: 'contraste', label: 'Contrasté', adjust: { contrast: 50, vibrance: 25, shadows: -12, highlights: 8 } },
  {
    id: 'vintage',
    label: 'Vintage',
    adjust: {
      temperature: 22,
      saturation: -22,
      contrast: -8,
      curves: {
        r: [[0, 0.12], [0.5, 0.55], [1, 0.97]],
        g: [[0, 0.07], [0.5, 0.5], [1, 0.92]],
        b: [[0, 0.2], [0.5, 0.45], [1, 0.8]],
      },
    },
  },
]

export const presetById = (id: string) => PRESETS.find(p => p.id === id)

export const adjustmentsFor = (id: string): Adjustments | null => {
  const p = presetById(id)
  return p ? { ...NEUTRAL, ...p.adjust } : null
}
