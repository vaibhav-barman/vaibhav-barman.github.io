/**
 * The intro: "VB" is written out in script, letter by letter, with a caret
 * gliding along behind the pen, then a silver seam is drawn corner to corner
 * and the screen splits along it, the two halves easing apart to show the site.
 *
 * It plays on every load and reload; the head script in index.html skips it
 * for Back/Forward and for arrivals from another page of this site.
 *
 * Smoothness: every moving part animates only transform and opacity (CSS
 * animations + the Web Animations API), so the browser runs them on the
 * compositor and they keep 60 fps while three.js downloads and compiles on the
 * main thread underneath. The letters are laid out from the start (no reflow
 * as they appear) and the whole writing sequence is scheduled up front with
 * animation delays, not timers.
 *
 * The overlay is prerendered (page.js intro()) and only visible when the inline
 * head script has added html.intro-on, so with JavaScript off nothing shows. It
 * holds until the 3D scene is ready, but never longer than holdMaxMs. Any click
 * or key skips it. Reduced motion: the letters fade in and the overlay fades out.
 */
import { config } from '../config.js'
import { state } from './bus.js'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const EASE = 'cubic-bezier(0.45, 0.05, 0.25, 1)'

export function initIntro({ sceneReady = Promise.resolve() } = {}) {
  const root = document.documentElement
  const el = document.getElementById('intro')
  if (!el || !root.classList.contains('intro-on')) {
    el?.remove()
    return Promise.resolve()
  }
  const { startMs, letterMs, writeMs, holdMinMs, holdMaxMs, openMs } = config.intro
  const calm = state.reducedMotion
  const start = performance.now()
  const marks = [...el.querySelectorAll('.intro-mark')] // one per half, kept in step
  const carets = marks.map((m) => m.querySelector('.intro-caret'))
  const count = marks[0].querySelectorAll('.intro-g').length
  const writingEnds = startMs + (count - 1) * letterMs + writeMs
  let caretAnims = []
  let opened = false
  let done

  el.style.setProperty('--start', `${startMs}ms`)
  el.style.setProperty('--step', `${letterMs}ms`)
  el.style.setProperty('--write', `${writeMs}ms`)
  el.style.setProperty('--open', `${openMs}ms`)

  // the seam runs corner to corner: a 1.5px bar rotated to the diagonal, drawn with scaleX
  const seam = el.querySelector('.intro-seam')
  const fit = () => {
    seam?.style.setProperty('--seam-len', `${Math.hypot(innerWidth, innerHeight)}px`)
    seam?.style.setProperty('--seam-angle', `${-Math.atan2(innerHeight, innerWidth)}rad`)
  }
  fit()
  addEventListener('resize', fit)

  const finished = new Promise((r) => (done = r))
  const cleanup = () => {
    if (!el.isConnected) return
    el.remove()
    root.classList.remove('intro-on')
    removeEventListener('pointerdown', skip)
    removeEventListener('keydown', skip)
    removeEventListener('resize', fit)
    done()
  }

  /** The caret: blinks, then glides to the end of each letter as it is written. */
  const runCaret = () => {
    const g = [...marks[0].querySelectorAll('.intro-g')]
    const gap = 6
    const x = (n) => (n < 0 ? g[0].offsetLeft - gap * 2 : g[n].offsetLeft + g[n].offsetWidth + gap)
    const frames = [{ transform: `translateX(${x(-1)}px)`, offset: 0 }]
    for (let i = 0; i < count; i++) {
      const from = (startMs + i * letterMs) / writingEnds
      const to = (startMs + i * letterMs + writeMs) / writingEnds
      frames.push({ transform: `translateX(${x(i - 1)}px)`, offset: Math.max(from, frames.at(-1).offset), easing: EASE })
      frames.push({ transform: `translateX(${x(i)}px)`, offset: Math.min(1, Math.max(to, frames.at(-1).offset)) })
    }
    carets.forEach((c) => c.animate(frames, { duration: writingEnds, fill: 'forwards' }))
    caretAnims = carets.map((c) =>
      c.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: 1000, iterations: Infinity }),
    )
  }

  const open = () => {
    if (opened) return
    opened = true
    caretAnims.forEach((a) => a.cancel()) // stop the blink; the caret keeps its place and fades
    carets.forEach((c) => c.animate([{ opacity: 0.8 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }))
    el.classList.add('is-typing', 'is-open')
    el.addEventListener('animationend', (e) => e.animationName === 'intro-done' && cleanup())
    setTimeout(cleanup, (calm ? 600 : openMs) + 800) // in case animationend never fires
  }
  function skip() {
    // jump the writing to its end, then open
    for (const a of marks.flatMap((m) => m.getAnimations({ subtree: true }))) {
      try {
        a.finish()
      } catch {
        /* the endless caret blink can't finish; open() cancels it */
      }
    }
    open()
  }
  addEventListener('pointerdown', skip, { once: true })
  addEventListener('keydown', skip, { once: true })

  if (calm) el.classList.add('is-calm')
  ;(async () => {
    // the font is inlined; wait (briefly) until it is decoded so the letters and caret are measured right
    await Promise.race([document.fonts?.load(`100px "VB Script"`, config.intro.letters) ?? Promise.resolve(), wait(400)])
    if (opened) return
    el.classList.add('is-typing')
    if (!calm) runCaret()
    const writing = calm ? startMs + count * 300 + 600 : writingEnds
    const elapsed = performance.now() - start
    await Promise.race([
      Promise.all([sceneReady, wait(Math.max(writing + 250, holdMinMs) - elapsed)]),
      wait(Math.max(writing + 250, holdMaxMs) - elapsed),
    ])
    open()
  })()
  return finished
}
