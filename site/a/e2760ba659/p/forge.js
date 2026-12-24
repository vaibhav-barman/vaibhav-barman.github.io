// Runs in a worker: builds every model from code while the page is still drawing the intro.
import { MODELS, build } from './craft.js'
const shade = fetch(new URL('ao.bin', import.meta.url)).then(async r => {
  if (!r.ok) return null
  const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true)
  return { map: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), b: new Uint8Array(b, 4 + n) }
}).catch(() => null)
onmessage = async e => {
  const ao = await shade
  for (const name of e.data || Object.keys(MODELS)) {
    const m = build(name), a = ao?.map[name]
    if (a && a[1] === m.pos.length / 3) for (let i = 0; i < a[1]; i++) m.nor[i * 4 + 3] = ao.b[a[0] + i] >> 1
    postMessage({ name, m }, [m.pos.buffer, m.nor.buffer, m.uv.buffer, m.mat.buffer, m.idx.buffer])
  }
  postMessage({ done: true })
}
