/**
 * The intro: "VB" is written out in script, letter by letter, then a silver seam is drawn corner to corner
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
  const count = marks[0].querySelectorAll('.intro-g').length
  const writingEnds = startMs + (count - 1) * letterMs + writeMs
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

  const open = () => {
    if (opened) return
    opened = true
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
        /* an animation that can't finish is left to the split */
      }
    }
    open()
  }
  addEventListener('pointerdown', skip, { once: true })
  addEventListener('keydown', skip, { once: true })

  if (calm) el.classList.add('is-calm')
  ;(async () => {
    // the font is inlined; wait (briefly) until it is decoded so the writing starts with the real letters
    await Promise.race([document.fonts?.load(`100px "VB Script"`, config.intro.letters) ?? Promise.resolve(), wait(400)])
    if (opened) return
    el.classList.add('is-typing')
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
