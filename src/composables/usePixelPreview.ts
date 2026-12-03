import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { toast } from 'vue-sonner'
import { decodedSize, type PixelRequest, type PixelResponse, type Region } from '@/lib/pixel-task'
import type { TaskClient } from '@/lib/task-worker'
import { useImageStore } from '@/stores/image'

/**
 * Aperçu d'un outil « pixel » (voir `lib/pixel-task.ts`) :
 * recalcule une version réduite de l'image à chaque changement de réglage,
 * et produit le fichier pleine taille à l'export.
 *
 * `params` doit renvoyer un objet simple (il est copié avant d'être envoyé au worker).
 */
export function usePixelPreview<P>(opts: {
  client: TaskClient<PixelRequest<P>, PixelResponse>
  params: () => P
  /** Plus grand côté de l'aperçu (assez pour un écran haute densité) */
  previewSize?: number
  /** Zone à montrer en pleine résolution (loupe à 100 %), ou null pour l'image entière */
  region?: () => Region | null
}) {
  const store = useImageStore()
  const size = opts.previewSize ?? 1400
  /** Résultat de l'aperçu */
  const result = shallowRef<ImageBitmap | null>(null)
  /** Source réduite à la taille de l'aperçu (comparaison avant/après, vignettes, histogramme) */
  const original = shallowRef<ImageBitmap | null>(null)
  const busy = ref(false)

  // copie simple : postMessage ne sait pas cloner les objets réactifs de Vue
  const snapshot = () => JSON.parse(JSON.stringify(opts.params())) as P

  function request(maxSide: number, encode?: PixelRequest<P>['encode']): PixelRequest<P> | null {
    const s = store.current
    if (!s) return null
    const region = encode ? undefined : opts.region?.() ?? undefined
    return {
      srcId: s.id, blob: s.blob, width: s.width, height: s.height, maxSide, params: snapshot(), encode,
      region: region && { ...region },
    }
  }

  function setResult(b: ImageBitmap | null) {
    result.value?.close()
    result.value = b
  }

  let pending = 0
  async function refresh() {
    const req = request(size)
    if (!req) { setResult(null); return }
    const id = ++pending
    busy.value = true
    try {
      const res = await opts.client.latest('apercu', req)
      if (res?.bitmap) setResult(res.bitmap)
    } catch {
      toast.error("Impossible de calculer l'aperçu de cette image.")
    } finally {
      if (id === pending) busy.value = false
    }
  }

  let loadToken = 0
  async function loadOriginal() {
    const s = store.current
    const token = ++loadToken
    original.value?.close()
    original.value = null
    setResult(null)
    if (!s) return
    const [w, h] = decodedSize({ width: s.width, height: s.height, maxSide: size })
    try {
      const bmp = await createImageBitmap(s.blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })
      if (token !== loadToken) { bmp.close(); return }
      original.value = bmp
    } catch {
      toast.error('Impossible de lire cette image.')
    }
  }

  watch(() => store.current?.id, () => { void loadOriginal() }, { immediate: true })
  watch([() => store.current?.id, () => JSON.stringify(opts.params()), () => JSON.stringify(opts.region?.() ?? null)], () => { void refresh() }, { immediate: true })

  onBeforeUnmount(() => {
    loadToken++
    opts.client.dispose()
    setResult(null)
    original.value?.close()
    original.value = null
  })

  /** Fichier pleine taille, pour ToolExport */
  async function renderFull(type: string, quality?: number): Promise<Blob> {
    const req = request(0, { type, quality })
    if (!req) throw new Error('Aucune image')
    const res = await opts.client.run(req)
    if (!res.blob) throw new Error('Rendu impossible')
    return res.blob
  }

  return { result, original, busy, renderFull, refresh }
}
