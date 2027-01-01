import { createGL } from './gl.js'
import { World } from './scene.js'
import { Flight, introView, S } from './flight.js'
import { drawAtlas } from './chart.js'
import { Wall } from './wall.js'
import { Stage, smooth, clamp, isSmall } from '../shared/stage.js'
import { projects } from '../shared/content.js'

const $ = s => document.querySelector(s), root = document.documentElement, intro = window.__intro || { load() {}, done: Promise.resolve(), drop() {}, view() {} }

// ---- words: the five projects share their facts with every other design; what each craft shows is told here
const CRAFT = {
  triagent: 'It flies as a crew capsule, because a person has to sign. Three wings, one for each MCP server. Eleven lamps around the hatch, one for each change that waited.',
  twelfthman: 'It flies as a ball with a stitched seam. There are 65 stitches, one for each case in the eval set.',
  blog: 'It flies as a telescope. The middle mirror is the plan, and the six around it are sections, swinging into line at the same time.',
  selfrag: 'It flies as a ring that turns back on itself. Eleven modules for the graph’s eleven nodes, four spokes for the four checks.',
  crag: 'It flies as a rack of four canisters, one for each passage. The dark one is let go, and a fresh one docks in its place.',
}
const slot = [...$('main').childNodes].find(n => n.nodeType === 8 && n.data === 'projects')
if (slot) { projects.forEach((p, i) => { const s = document.createElement('section'); s.id = p.id; s.dataset.scene = p.id; s.className = 'craft gutter' + (i % 2 ? ' r' : ''); s.innerHTML = `<div><h2>${p.name}</h2><p class="lead">${p.text}</p><dl class="io"><dt>In</dt><dd>${p.in}</dd><dt>Out</dt><dd>${p.out}</dd></dl><ul class="nums">${p.nums.map(([b, t]) => `<li><b>${b}</b>${t}</li>`).join('')}</ul><p class="note">${CRAFT[p.id]}</p><div class="links"><a href="${p.url}">Code on GitHub</a>${p.live ? `<a href="${p.live}">Live demo</a>` : ''}</div></div>`; slot.before(s) }); slot.remove() }

// The picture is as tall as the page can get, so a phone's sliding address bar never makes it start over.
class Screen extends Stage {
  size() {
    const d = Math.min(devicePixelRatio || 1, this.maxDpr) * this.scale, W = this.canvas.clientWidth || innerWidth, H = this.tallest = this.canvas.clientHeight || innerHeight, w = Math.max(2, Math.round(W * d)), h = Math.max(2, Math.round(H * d))
    if (this.w === w && this.h === h) return
    this.w = this.canvas.width = w; this.h = this.canvas.height = h; this.aspect = w / h; this.px = d; this.onResize?.(w, h, this)
  }
  // The picture stays as sharp as this machine can hold. Speed is judged by frames that come late, never by how long a steady
  // frame takes, so after a busy moment the sharpness always comes back, also on a 60 Hz screen.
  start() {
    this.size(); this.y = scrollY; this.vy = 0; this.s = this.target(); if (this.still) { this.t = 12; this.once(); return this }
    const g = this.pace = { beat: this.beat || 16.7, every: 1, bad: 0, good: 0, calm: performance.now() + 2200, wait: 6000, stuck: 0, log: [] }; let last = performance.now(), drawn = last, win = [], k = 0
    const tick = now => {
      if (this.filming) return; requestAnimationFrame(tick); const raw = now - last; last = now
      if (raw > 250) { win = []; g.calm = now + 900 } // the page was hidden or busy with something else
      if (++k % g.every) return
      const gap = now - drawn; drawn = now; if (gap < 250) win.push(gap); if (win.length >= 40) this.judge(win.splice(0), now)
      this.dt = Math.min(gap / 1000, .05); this.t += this.dt; this.step(this.dt); this.render(this)
    }
    requestAnimationFrame(tick); return this
  }
  judge(w, now) {
    const g = this.pace, sum = w.reduce((a, b) => a + b, 0), mean = sum / w.length, mid = [...w].sort((a, b) => a - b)[w.length >> 1] / g.every; if (mid < g.beat) g.beat = Math.max(mid, 4)
    const late = w.filter(x => x > g.beat * g.every * 1.4).length / w.length; if (now < g.calm) return
    if (late <= .10) { g.bad = 0; if (late < .05) { g.good += sum; g.from = 0 } else g.good = 0; if (g.good > g.wait && this.scale < 1 && Math.abs(this.vy) < 60) { this.to(Math.min(1, this.scale / .86), now); g.up = now } return }
    g.good = 0; if (++g.bad < 2 || now < g.stuck) return; g.bad = 0
    if (g.beat < 11 && g.every === 1) { g.every = 2; g.calm = now + 800; return } // a fast screen: a steady 60 beats an uneven 120
    if (g.up && now - g.up < 9000) { g.wait = Math.min(g.wait * 3, 90000); g.up = 0 }
    if (!g.from) { g.from = this.scale; g.gap = mean }
    if (this.scale > this.minScale) this.to(Math.max(this.minScale, this.scale * .86), now)
    else if (mean > g.gap * .85) { this.to(g.from, now); g.from = 0; g.stuck = now + 45000 } // fewer pixels did not help, so the machine is busy with something else: take them back
  }
  to(x, now) { this.scale = x > .97 ? 1 : x; this.pace.good = this.pace.bad = 0; this.pace.calm = now + 700; this.pace.log.push(+this.scale.toFixed(2)); this.size() }
}
const canvas = $('#sky'), gl = createGL(canvas, /[?&]film/.test(location.search)), small = isSmall()
if (gl) start().catch(e => { console.error(e); plain() }); else plain()
function plain() { root.classList.add('no-gl'); intro.load(1); intro.done.then(() => { root.classList.add('ready'); intro.drop() }) } // no WebGL2: the page still works, over a picture

async function start() {
  // ---- loading. The pencil is told how far along we are and never gets ahead of it.
  const part = { code: .08, font: .04, earth: .20, shaders: .26, models: .14, bake: .10, warm: .18 }, got = {}, step = (k, f = 1) => { got[k] = Math.max(got[k] || 0, f); let n = 0; for (const i in part) n += part[i] * (got[i] || 0); intro.load(n) }
  step('code'); const turn = () => new Promise(r => setTimeout(r)), at = f => new URL(f, import.meta.url)
  const world = new World(gl, { small }), flight = new Flight(world)
  const models = new Promise((ok, no) => { const w = new Worker(at('forge.js'), { type: 'module' }); let n = 0; w.onerror = no; w.onmessage = e => { if (e.data.done) { step('models'); w.terminate(); ok() } else { world.add(e.data.name, e.data.m); step('models', ++n / 11) } }; w.postMessage(null) }).catch(async () => { const { MODELS, build } = await import('./craft.js'); for (const n in MODELS) { world.add(n, build(n)); await turn() } step('models') })
  const earth = (async () => {
    const r = await fetch(at('earth.webp')), total = 449078, parts = [], rd = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; step('earth', Math.min(.9, n / total)) }
    const o = small ? { resizeWidth: 1024, resizeQuality: 'high' } : {}, bm = await createImageBitmap(new Blob(parts, { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...o }); world.image('earth', bm, { flip: false, format: 'r8', mips: true, aniso: 4 }); step('earth')
  })()
  const fonts = Promise.race([Promise.all(['400 24px Jost', '600 24px Jost'].map(f => document.fonts.load(f).catch(() => {}))), new Promise(r => setTimeout(r, 2500))])
  await world.progs.ready(f => step('shaders', f))
  { const jobs = 14; let n = 0; for (const _ of world.bake()) { step('bake', ++n / jobs); await turn() } step('bake') }
  await fonts; step('font')
  world.image('atlas', drawAtlas(c => window.Pen().decal(c, (w, h) => { const k = document.createElement('canvas'); k.width = w; k.height = h; return k })), { format: 'r8', mips: true, aniso: 8 })
  await Promise.all([models, earth])

  let mode = 'wait', t0 = 0, sound = null, hud = 0
  const board = $('.board'), wall = board && !matchMedia('(prefers-reduced-motion: reduce)').matches ? new Wall(world, board) : null; if (wall) { root.classList.add('wall3d'); flight.wall = wall; document.fonts?.ready.then(() => wall.W && wall.layout()) }
  const stage = window.__stage = new Screen({
    canvas, stack: 760, maxDpr: 1.5, startScale: small ? .9 : 1, minScale: small ? .5 : .55, follow: 10,
    resize: (w, h) => { world.resize(w, h); wall?.fit() },
    render(st) {
      if (mode === 'reveal') { // lamps come on one bank at a time, then the camera pulls back
        const e = st.still ? 9 : (performance.now() - t0) / 1000, fl = (a, k) => e < a ? 0 : k * (e < a + .07 ? 1 : e < a + .13 ? .25 : 1); flight.lamps = Math.min(1, fl(.12, .28) + fl(.52, .27) + fl(.86, .45)); flight.row = smooth(1.5, 2.9, e); flight.ink = .05 + .85 * (1 - smooth(.5, 1.6, e))
        const hurry = smooth(.02, .30, scrollY / innerHeight); flight.intro = (1 - smooth(.95, 3.75, e)) * (1 - hurry); if (e > 3.8) { mode = 'fly'; flight.intro = 0; flight.lamps = flight.row = 1; flight.ink = .05 }
      }
      flight.render(st)
      if (++hud % 5 === 0 || st.still) instruments(st)
      root.classList.toggle('away', st.s > .35)
    },
  })
  window.__flight = flight
  // where the words are on screen right now: the block of this chapter and of the next
  const blocks = stage.els.map(e => { const d = e.querySelector(':scope > div'); return d && !d.classList.contains('board') && { name: e.dataset.scene, d, a: d.firstElementChild.classList.contains('sr') ? d.children[1] : d.firstElementChild, z: d.lastElementChild } })
  flight.words = st => { const W = canvas.clientWidth, H = st.tallest, i = Math.floor(st.s), o = []; for (const b of [blocks[i], blocks[i + 1]]) { if (!b) continue; const d = b.d.getBoundingClientRect(), y0 = b.a.getBoundingClientRect().top, y1 = b.z.getBoundingClientRect().bottom; if (y1 < -60 || y0 > H + 60) continue; o.push({ name: b.name, box: [(d.left + d.right) / 2 / W, 1 - (y0 + y1) / 2 / H, (d.right - d.left) / 2 / W, (y1 - y0) / 2 / H] }) } return o }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stage.filming = true; root.classList.add('no-gl') }) // the graphics chip was taken away: show the picture, come back when it does
  canvas.addEventListener('webglcontextrestored', () => location.reload())

  // ---- the instrument line
  const el = { esc: $('#esc'), ship: $('#ship'), earth: $('#earth') }, clock = x => { const s = Math.abs(x) | 0, d = Math.floor(s / 86400), y = Math.floor(d / 365), p = n => String(n).padStart(2, '0'), T = x < 0 ? '−' : ''; if (y > 9999) return y > 9e6 ? 'forever' : `${y.toLocaleString('en-US')} years`; if (y) return `${y.toLocaleString('en-US')} y ${d % 365} d`; if (d) return `${T}${d} d ${Math.floor(s / 3600) % 24} h`; return `${T}${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` }
  function instruments(st) {
    const r = flight.readout(st), e = r.esc, live = st.still ? 0 : st.t % 3600; el.esc.textContent = e < 100 ? e.toFixed(2) : Math.round(e).toLocaleString('en-US'); el.ship.textContent = r.gone ? 'no signal' : clock(r.ship + live); el.earth.textContent = clock(r.earth + live)
    if (sound) { const s = st.s, q = st.hold('lift'), f = s < 1.9 ? 0 : s < 3 ? smooth(.07, .13, q) * (1 - smooth(2.6, 3, s) * .5) : s < 4 ? .5 * (1 - smooth(.84, .95, st.hold('ascent'))) : 0; sound.set({ fire: f, night: 1 - smooth(1.8, 2.6, s), space: smooth(3.4, 4, s), near: smooth(10.3, 11, s) * .6 + st.hold('fall') * .4, gone: r.gone }) }
  }

  // ---- rehearse every scene once behind the sketch: compiles pipelines, uploads textures, and times the heavy ones
  const px = new Uint8Array(4), show = [[0, {}], [2, { lift: .5 }], [3, { ascent: .3 }], [3, { ascent: .8 }], [3.75, {}], [4, {}], [5, {}], [6, {}], [7, {}], [8, {}], [9, {}], [10, {}], [11, { fall: .6 }]]; 
  const thr = stage.through, shot = () => { const a = performance.now(); flight.render(stage); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a }; stage.through = () => .6
  for (let i = 0; i < show.length; i++) { stage.fixed = show[i][0]; stage.holds = show[i][1]; stage.s = stage.fixed; for (let k = 0; k < 2; k++) shot(); step('warm', (i + 1) / show.length * .98); await turn() }
  stage.fixed = stage.s = 2; stage.holds = { lift: .5 }; let best = 1e9, spent = 0; for (let k = 0; k < 7 && spent < 140; k++) { const ms = shot(); spent += ms; best = Math.min(best, ms) } // the heaviest moment, once the graphics chip is awake
  stage.through = thr; delete stage.fixed; delete stage.holds; stage.s = stage.target()
  if (best > 13) { stage.scale = Math.max(stage.minScale, stage.scale * Math.max(.6, Math.sqrt(12.5 / best))); stage.size() }

  // ---- hand over: the sketch on the page and the sketch on the hull are the same drawing in the same place
  const top = stage.s < .3 && !stage.still; flight.intro = top ? 1 : 0; flight.lamps = top ? 0 : 1; flight.row = top ? 0 : 1; flight.ink = top ? .9 : .05; if (top) { mode = 'hold'; flight.render(stage) }
  step('warm'); { const v = []; let a = 0, on = true; const f = t => { if (a) v.push(t - a); a = t; on && requestAnimationFrame(f) }; requestAnimationFrame(f); await intro.done; on = false; v.sort((a, b) => a - b); if (v.length > 7) stage.beat = Math.max(4, v[v.length >> 2]) } // how often this screen refreshes, while there is little to draw
  root.classList.remove('no-gl'); root.classList.add('ready'); mode = top ? 'reveal' : 'fly'; t0 = performance.now(); if (top) flight.render(stage); intro.drop(); stage.start()

  // ---- controls
  const fly = $('#go'), stopAt = n => { const k = stage.stops[stage.names.indexOf(n)]; return [k.a - stage.vh / 2, k.b - stage.vh / 2] }; let auto = 0
  const legs = () => { const l = stopAt('lift'), a = stopAt('ascent'), p = stopAt('triagent')[0]; return [[l[0], 1.6], [l[0] + (l[1] - l[0]) * .10, 1.0], [l[1], 7.2], [a[0], 2.5], [a[1], 10.8], [p + innerHeight * .10, 3.0]] }
  const launch = () => { // the flight flies itself until the first craft; any touch hands control back
    if (stage.still) { document.getElementById('triagent').scrollIntoView(); return }
    const id = ++auto, L = legs(); let y0 = scrollY, i = 0, t = 0, last = performance.now(); root.classList.add('auto')
    const tick = now => { if (id !== auto) { root.classList.remove('auto'); return } t += Math.min(.05, (now - last) / 1000); last = now; while (i < L.length && t > L[i][1]) { t -= L[i][1]; y0 = L[i][0]; i++ } if (i >= L.length) { auto++; root.classList.remove('auto'); return } const k = t / L[i][1], e = i === 0 ? k * k * (3 - 2 * k) : i === L.length - 1 ? 1 - (1 - k) * (1 - k) : k; scrollTo({ top: y0 + (L[i][0] - y0) * e, behavior: 'instant' }); requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  }
  document.querySelectorAll('[data-launch]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); launch() }))
  for (const k of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(k, e => { if (!e.target.closest?.('[data-launch]')) auto++ }, { passive: true })
  const snd = $('#sound'); snd.hidden = false; snd.addEventListener('click', async () => { const on = snd.getAttribute('aria-pressed') !== 'true'; snd.setAttribute('aria-pressed', on); if (!sound) { try { sound = (await import('./sound.js')).makeSound() } catch { snd.hidden = true; return } } sound.on(on) })
  // drag a spacecraft, or the black hole at the end, to turn it
  let grab = null
  for (const s of document.querySelectorAll('.craft,#contact')) {
    s.addEventListener('pointerdown', e => { if ((e.target !== s && e.target !== s.firstElementChild) || e.button) return; grab = { x: e.clientX, t: performance.now() }; flight.held = true; flight.yawV = 0; s.setPointerCapture(e.pointerId); root.classList.add('grab') })
    s.addEventListener('pointermove', e => { if (!grab) return; const now = performance.now(), d = (e.clientX - grab.x) / Math.max(innerWidth, 700) * 5.4; flight.yaw += d; flight.yawV = flight.yawV * .6 + d / Math.max(.008, (now - grab.t) / 1000) * .4; grab = { x: e.clientX, t: now }; stage.still && stage.once() })
    for (const k of ['pointerup', 'pointercancel']) s.addEventListener(k, () => { if (!grab) return; if (performance.now() - grab.t > 90) flight.yawV = 0; flight.yawV = clamp(flight.yawV, -5, 5); grab = null; flight.held = false; root.classList.remove('grab') })
  }
  // the flight path on the right edge
  const dots = [...document.querySelectorAll('.path a')], ids = dots.map(a => a.hash.slice(1)), io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) dots.forEach((a, i) => ids[i] === e.target.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')) }, { rootMargin: '-50% 0px -50% 0px' }); ids.forEach(i => { const n = document.getElementById(i); n && io.observe(n) })
}
