/**
 * Masques et champs de distance, sans DOM (worker ou page).
 * Partagés par la Découpe papier et l'Autocollant.
 */

/* ---------- distance euclidienne (Felzenszwalb) ---------- */
export const INF = 1e20
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF
  for (let q = 1; q < n; q++) {
    let s = ((f[q]! + q * q) - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
    while (s <= z[k]!) { k--; s = ((f[q]! + q * q) - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!) }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF
  }
  k = 0
  for (let q = 0; q < n; q++) { while (z[k + 1]! < q) k++; const t = q - v[k]!; d[q] = t * t + f[v[k]!]! }
}
// grid : 0 sur les pixels source, INF ailleurs → distance (racine)
export function edt(grid: Float32Array, W: number, H: number) {
  const n = Math.max(W, H), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1)
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = grid[y * W + x]!; edt1d(f, H, d, v, z); for (let y = 0; y < H; y++) grid[y * W + x] = d[y]! }
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) f[x] = grid[o + x]!; edt1d(f, W, d, v, z); for (let x = 0; x < W; x++) grid[o + x] = Math.sqrt(d[x]!) }
  return grid
}

export function boxBlurAlpha(data: Uint8ClampedArray, W: number, H: number, r: number) {
  if (r < 1) return
  const a = new Float32Array(W * H), t = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) a[i] = data[i * 4 + 3]!
  const pass = (src: Float32Array, dst: Float32Array, len: number, count: number, stride: number, step: number) => {
    for (let c = 0; c < count; c++) {
      const base = c * stride; let sum = 0; const w = 2 * r + 1
      for (let k = -r; k <= r; k++) sum += src[base + Math.min(len - 1, Math.max(0, k)) * step]!
      for (let i = 0; i < len; i++) {
        dst[base + i * step] = sum / w
        sum += src[base + Math.min(len - 1, i + r + 1) * step]! - src[base + Math.max(0, i - r) * step]!
      }
    }
  }
  for (let p = 0; p < 3; p++) { pass(a, t, W, H, W, 1); pass(t, a, H, W, 1, W) }
  for (let i = 0; i < W * H; i++) data[i * 4 + 3] = a[i]!
}

/** Bouche les trous d'un masque binaire (zones vides non reliées au bord). */
export function fillHoles(m: Uint8Array, W: number, H: number) {
  const N = W * H, out = new Uint8Array(N), st = new Int32Array(N)
  let top = 0
  const push = (i: number) => { if (!m[i] && !out[i]) { out[i] = 1; st[top++] = i } }
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x) }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1) }
  while (top) {
    const i = st[--top]!, x = i % W
    if (x > 0) push(i - 1)
    if (x < W - 1) push(i + 1)
    if (i >= W) push(i - W)
    if (i < N - W) push(i + W)
  }
  for (let i = 0; i < N; i++) if (!out[i]) m[i] = 1
}
