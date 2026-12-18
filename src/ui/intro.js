/**
 * The intro: "VB" is written out in script, letter by letter, with a caret,
 * then a silver seam is drawn corner to corner and the screen splits along it,
 * the two halves sliding apart to show the site.
 *
 * The overlay is prerendered (page.js intro()) and only visible when the inline
 * head script has added html.intro-on, so with JavaScript off nothing shows. It
 * holds until the 3D scene is ready (it compiles behind the curtain), but never
 * longer than config.intro.holdMaxMs. Any click or key skips it. Reduced
 * motion: the letters fade in and the overlay fades out, no split.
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
  const { letterMs, holdMinMs, holdMaxMs, storageKey } = config.intro
  const marks = [...el.querySelectorAll('.intro-mark')] // one per half, kept in step
  const letters = [...marks[0].querySelectorAll('.intro-l')].map((_, i) => i)
  const write = (i) => marks.forEach((m) => m.querySelectorAll('.intro-l')[i]?.classList.add('on'))
  const start = performance.now()
  let opened = false
  let done

  const finished = new Promise((r) => (done = r))
  const cleanup = () => {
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
    try {
      sessionStorage.setItem(storageKey, '1')
    } catch {
      /* storage blocked: it just plays again next time */
    }
    el.classList.add('is-typed', 'is-open')
    el.addEventListener('animationend', (e) => e.animationName === 'intro-done' && cleanup())
    setTimeout(cleanup, 2000) // in case animationend never fires
  }
  function skip() {
    letters.forEach(write)
    open()
  }
  addEventListener('pointerdown', skip, { once: true })
  addEventListener('keydown', skip, { once: true })

  // the seam runs corner to corner in real pixels (so the stroke stays 1.5px)
  const seam = el.querySelector('.intro-seam')
  const fit = () => {
    seam?.setAttribute('viewBox', `0 0 ${innerWidth} ${innerHeight}`)
    seam?.querySelector('line')?.setAttribute('x1', innerWidth)
    seam?.querySelector('line')?.setAttribute('y2', innerHeight)
  }
  fit()
  addEventListener('resize', fit)
  if (state.reducedMotion) el.classList.add('is-calm')
  ;(async () => {
    await wait(220)
    for (const i of letters) {
      if (opened) return
      write(i)
      await wait(letterMs)
    }
    el.classList.add('is-typed')
    const elapsed = performance.now() - start
    await Promise.race([Promise.all([sceneReady, wait(Math.max(0, holdMinMs - elapsed))]), wait(Math.max(0, holdMaxMs - elapsed))])
    open()
  })()
  return finished
}
