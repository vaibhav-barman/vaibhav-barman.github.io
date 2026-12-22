// Drives one full-screen scene from the page's scroll position.
//
// Sections marked [data-scene] become stops 0, 1, 2 ... `s` runs between them, rests
// while a tall section is being read, and `hold(i)` gives 0..1 progress inside section i.
// Both come from one smoothed scroll position, so a rest starts and ends without a jump.
// Resolution adapts to the device; reduced motion is respected.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export { clamp }
// Phones only: a short laptop window still gets full quality.
export const isSmall = () => innerWidth < 600 || (Math.min(innerWidth, innerHeight) < 600 && matchMedia('(pointer: coarse)').matches)

// Inside a preview frame, outside links open in their own tab.
if (self !== top) document.addEventListener('click', e => { const a = e.target.closest?.('a[href^="http"]'); if (a) { a.target = '_blank'; a.rel = 'noopener' } }, true)

export class Stage {
  constructor({ canvas, render, resize, stack = 760, maxDpr = 1.5, minScale = 0.45, startScale = 1, follow = 13 }) {
    Object.assign(this, { canvas, render, stack, onResize: resize, maxDpr, minScale, follow })
    this.scale = startScale
    this.t = 0; this.dt = 0; this.s = 0; this.vel = 0; this.y = 0; this.vy = 0
    this.pointer = { x: 0, y: 0, tx: 0, ty: 0, down: false, active: false }
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.filming = false
    this.els = [...document.querySelectorAll('[data-scene]')]
    this.names = this.els.map(e => e.dataset.scene)
    this.measure = this.measure.bind(this)
    addEventListener('resize', () => { this.measure(); this.size(); if (this.still) this.once() })
    document.fonts?.ready.then(() => { this.measure(); if (this.still) this.once() })
    addEventListener('load', () => this.measure())
    addEventListener('pointermove', e => {
      const p = this.pointer
      p.tx = (e.clientX / innerWidth) * 2 - 1
      p.ty = 1 - (e.clientY / innerHeight) * 2
      p.active = true
    }, { passive: true })
    if (this.still) addEventListener('scroll', () => this.once(), { passive: true })
    this.measure(); this.size()
  }

  measure() {
    this.vh = innerHeight
    this.portrait = innerWidth <= this.stack || innerWidth / innerHeight < 0.9 // words below, scene above
    this.short = clamp((740 - innerHeight) / 190) // 0 on a full-height window, 1 when it is very low
    const y0 = scrollY
    this.stops = this.els.map(el => {
      const r = el.getBoundingClientRect(), top = r.top + y0, h = r.height
      const a = top + Math.min(h, this.vh) / 2, b = top + h - Math.min(h, this.vh) / 2
      return { a, b: Math.max(a, b), top, h }
    })
  }

  size() {
    const d = Math.min(devicePixelRatio || 1, this.maxDpr) * this.scale
    const w = Math.max(2, Math.round(innerWidth * d)), h = Math.max(2, Math.round(innerHeight * d))
    if (this.w === w && this.h === h) return
    this.w = this.canvas.width = w; this.h = this.canvas.height = h
    this.aspect = w / h; this.px = d
    this.onResize?.(w, h, this)
  }

  // Continuous section index at the current scroll position.
  target(y = scrollY) {
    if (this.fixed !== undefined) return this.fixed
    const f = y + this.vh / 2, st = this.stops
    if (!st.length || f <= st[0].b) return 0
    for (let i = 0; i < st.length; i++) {
      if (f <= st[i].b) return i
      const n = st[i + 1]
      if (n && f < n.a) return i + (f - st[i].b) / (n.a - st[i].b)
    }
    return st.length - 1
  }

  hold(i) {
    if (this.holds && i in this.holds) return this.holds[i]
    const st = this.stops[typeof i === 'string' ? this.names.indexOf(i) : i]
    if (!st) return 0
    return clamp((this.y + this.vh / 2 - st.a) / Math.max(1, st.b - st.a))
  }

  // Raw progress of a section through the viewport: 0 as it enters, 1 as it leaves.
  through(i) {
    const st = this.stops[typeof i === 'string' ? this.names.indexOf(i) : i]
    if (!st) return 0
    return clamp((this.y + this.vh - st.top) / (st.h + this.vh))
  }

  step(dt) {
    const s0 = this.s
    if (this.still || this.filming) { this.y = scrollY; this.vy = 0 }
    else { // a critically damped spring: speed changes gradually, even on a notched wheel
      const w = this.follow, x = this.y - scrollY, a = (this.vy + w * x) * dt, e = Math.exp(-w * dt)
      this.y = scrollY + (x + a) * e; this.vy = (this.vy - w * a) * e
      if (Math.abs(this.y - scrollY) < .01 && Math.abs(this.vy) < .5) { this.y = scrollY; this.vy = 0 }
    }
    this.s = this.target(this.y)
    this.vel = (this.s - s0) / Math.max(dt, 1e-3)
    const p = this.pointer, pk = this.filming ? 1 : 1 - Math.pow(0.94, dt * 60)
    p.x += (p.tx - p.x) * pk; p.y += (p.ty - p.y) * pk
  }

  start() {
    this.size(); this.y = scrollY; this.vy = 0; this.s = this.target()
    if (this.still) { this.t = 12; this.once(); return this }
    let last = performance.now(), acc = 0, n = 0, late = 0, cool = 2, beat = 1
    const tick = now => {
      if (this.filming) return
      const raw = (now - last) / 1000; last = now
      this.dt = Math.min(raw, 0.05); this.t += this.dt
      // Adapt resolution, a step at a time, when frames are being missed. The first second is ignored.
      if (raw < 0.2) { acc += raw; n++; if (raw > beat * 1.6) late++ }
      if (n >= 30) {
        const ms = (acc / n) * 1000, missed = late; beat = Math.min(beat, acc / n); acc = 0; n = 0; late = 0; cool--
        if ((ms > 21 || missed > 4) && this.scale > this.minScale && cool < 0) { this.scale = Math.max(this.minScale, this.scale * 0.86); this.size(); cool = 1 }
        else if (ms < 11 && !missed && this.scale < 1 && cool < -10) { this.scale = Math.min(1, this.scale * 1.08); this.size(); cool = 1 }
      }
      this.step(this.dt); this.render(this)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    return this
  }

  once() { this.step(1); this.render(this) }

  // Time the heaviest frame once and start at a resolution this machine can hold.
  calibrate(draw, budget = 12) {
    const gl = this.canvas.getContext('webgl2'), px = new Uint8Array(4), s = this.s; let ms = 1e9
    try { for (let i = 0; i < 6; i++) { const t = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 1) ms = Math.min(ms, performance.now() - t); if (i > 2 && ms > 60) break } } catch { return }
    this.s = s; if (ms > budget && ms < 1e9) { this.scale = Math.max(this.minScale, this.scale * Math.max(.62, Math.sqrt(budget / ms))); this.size() }
  }

  // Deterministic frames for stills and loops.
  film(t, { y = scrollY, dt = 0, scale, s, holds } = {}) {
    this.filming = true; this.fixed = s; this.holds = holds
    if (scale && scale !== this.scale) { this.scale = scale; this.maxDpr = 4; this.size() }
    scrollTo(0, y); this.measure()
    this.t = t; this.dt = dt; this.step(dt || 1); this.render(this)
  }
}

// Piecewise keyframes over the section index. Each key is an object of numbers or arrays.
export function keys(list, ease = x => x * x * (3 - 2 * x)) {
  return s => {
    const i = Math.max(0, Math.min(list.length - 1, Math.floor(s))), a = list[i], b = list[Math.min(list.length - 1, i + 1)]
    const f = ease(clamp(s - i)), o = {}
    for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, j) => mix(v, b[k][j], f)) : mix(a[k], b[k], f)
    return o
  }
}
