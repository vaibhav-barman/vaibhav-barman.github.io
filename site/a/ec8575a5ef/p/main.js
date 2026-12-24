import * as T from '../shared/three.module.min.js'
import { Stage, keys, mix, smooth, clamp, isSmall } from '../shared/stage.js'
import { Post, makeRenderer } from '../shared/post.js'
import { projects } from '../shared/content.js'
import { makeBackground, makeSmoke } from './world.js'
import { buildRocket, buildTower, buildSatellite } from './vehicle.js'

const $ = s => document.querySelector(s)
const slot = [...$('main').childNodes].find(n => n.nodeType === 8 && n.data === 'projects')
if (slot) projects.forEach((p, i) => {
  const s = document.createElement('section')
  s.id = p.id; s.dataset.scene = p.id; s.className = 'gutter' + (i % 2 ? ' r' : '')
  s.innerHTML = `<div><h2>${p.name}</h2><dl class="io"><dt>In</dt><dd>${p.in}</dd><dt>Out</dt><dd>${p.out}</dd></dl><p>${p.text}</p>
    <ul class="nums">${p.nums.map(([b, t]) => `<li><b>${b}</b>${t}</li>`).join('')}</ul>
    <div class="links"><a href="${p.url}">Code on GitHub</a>${p.live ? `<a href="${p.live}">Live demo</a>` : ''}</div></div>`
  slot.before(s)
})
slot?.remove()

const canvas = $('#sky'), renderer = makeRenderer(canvas), D = Math.PI / 180
if (renderer) await start()

async function start() {
  const small = isSmall()
  await Promise.race([Promise.all([document.fonts.load('800 80px Saira'), document.fonts.load('600 80px Saira')]), new Promise(r => setTimeout(r, 2500))])
  const at = f => new URL(f, import.meta.url).href
  const load = (u, srgb) => new Promise(ok => new T.TextureLoader().load(u, t => { t.colorSpace = T.NoColorSpace; t.generateMipmaps = !!srgb; t.minFilter = srgb ? T.LinearMipmapLinearFilter : T.LinearFilter; t.wrapS = T.RepeatWrapping; ok(t) }, undefined, () => ok(new T.DataTexture(new Uint8Array(4), 1, 1))))
  const [day, night, puff] = await Promise.all([load(at('img/day.jpg')), load(at('img/night.jpg')), load(at('img/smoke.png'))])
  const post = new Post(renderer, { samples: small ? 2 : 4 })
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .1, 4000)
  const bg = makeBackground(day, night); scene.add(bg.mesh)

  // Reflections: a dusk room for the pad, a black one with Earthglow for space.
  const pm = new T.PMREMGenerator(renderer), env = (stops, lights) => {
    const s = new T.Scene(), g = new T.SphereGeometry(10, 48, 32), p = g.attributes.position, col = []
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10, c = new T.Color(); let a = stops[0], b = stops[stops.length - 1]; for (let j = 0; j < stops.length - 1; j++) if (y >= stops[j][0] && y <= stops[j + 1][0]) { a = stops[j]; b = stops[j + 1] } c.set(a[1]).lerp(new T.Color(b[1]), clamp((y - a[0]) / (b[0] - a[0] || 1))); col.push(c.r, c.g, c.b) }
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); s.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })))
    for (const [x, y, z, w, h, c, k] of lights) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
    return pm.fromScene(s, .03).texture
  }
  const dusk = env([[-1, '#0a0a18'], [-.05, '#2a1c38'], [.0, '#f0a07a'], [.12, '#b4607e'], [.4, '#3a3a80'], [1, '#101338']], [[-6, .8, -7, 7, 1.6, '#ff9a5a', 5], [-7, -5, 6, 1.6, 3, '#dfe6ff', 9], [8, -5, 5, 1.6, 3, '#dfe6ff', 7]])
  const space = env([[-1, '#0b1730'], [-.42, '#0f2247'], [-.3, '#3a5e9a'], [-.24, '#02030a'], [1, '#010208']], [[-7, -1.2, -5, 1.3, 1.3, '#ffe2bd', 90], [6, 5, 7, 5, 3, '#8fa4d8', .5]])

  const sun = new T.DirectionalLight('#ffb184', 2), hemi = new T.HemisphereLight('#6a70c8', '#2a1a30', .8); scene.add(sun, hemi)
  const key = new T.DirectionalLight('#fff1e0', 0); scene.add(key, key.target)
  const flame = new T.PointLight('#ff9a4a', 0, 90, 1.6); scene.add(flame)
  const spots = [[-13, 9], [12, 10], [13, -9]].map(([x, z]) => { const s = new T.SpotLight('#d9e2ff', 0, 90, .42, .7, 1.2); s.position.set(x, -2, z); s.target.position.set(0, 13, 0); return s })

  const { group: rocket, parts, CL } = buildRocket(); scene.add(rocket)
  const pad = buildTower(); const site = new T.Group(); site.add(pad.group); spots.forEach(s => { s.x0 = s.position.x; s.z0 = s.position.z; scene.add(s, s.target) }); scene.add(site)
  const sat = buildSatellite(); scene.add(sat.group); sat.group.scale.setScalar(.74)
  const jets = makeSmoke(puff, small ? 90 : 190), trail = makeSmoke(puff, small ? 70 : 130), bank = makeSmoke(puff, small ? 34 : 64)
  jets.u.mode.value = 0; trail.u.mode.value = 1; bank.u.mode.value = 2; bank.mesh.renderOrder = -5; jets.mesh.renderOrder = 3; trail.mesh.renderOrder = 2
  bank.u.key.value.set('#ffb088'); bank.u.top.value.set('#8b7fc4'); bank.u.fill.value.set('#4a3a78')
  scene.add(jets.mesh, trail.mesh, bank.mesh)
  const plumes = [...parts.boosters.flatMap(b => b.plumes), ...parts.corePlumes, parts.vac, parts.vac2]

  const wide = [
    { az: 24, el: -4, d: 45, y: 10.0, sx: .40, sy: -.02, fov: 32, tilt: 0, sc: [.16, .3, .42, .16] },
    { az: -30, el: -10, d: 23, y: 8.2, sx: -.44, sy: -.05, fov: 34, tilt: 0, sc: [.78, .5, .56, .62] },
    { az: 12, el: -2.5, d: 59, y: 6.5, sx: 0, sy: -.07, fov: 32, tilt: 0, sc: [.5, .5, .5, 0] },
    { az: -32, el: 13, d: 50, y: 6.5, sx: .42, sy: 0, fov: 32, tilt: 16, sc: [.2, .5, .56, .6] },
    { az: 34, el: 17, d: 48, y: 8, sx: -.42, sy: .02, fov: 32, tilt: 40, sc: [.8, .5, .56, .55] },
    { az: -16, el: 16, d: 27, y: 16, sx: .42, sy: -.05, fov: 32, tilt: 58, sc: [.2, .5, .56, .55] },
    { az: 30, el: 12, d: 40, y: 10, sx: -.44, sy: .06, fov: 32, tilt: 74, sc: [.8, .5, .56, .55] },
    { az: 30, el: 13, d: 11.5, y: 0, sx: .44, sy: .02, fov: 32, tilt: 82, sc: [.2, .5, .56, .55] },
    { az: 14, el: 27, d: 14, y: 0, sx: -.52, sy: .30, fov: 34, tilt: 82, sc: [.82, .5, .58, .62] },
    { az: 6, el: 15, d: 13.2, y: 0, sx: .50, sy: .10, fov: 32, tilt: 82, sc: [.18, .5, .56, .66] },
    { az: 14, el: 24, d: 12.5, y: 0, sx: 0, sy: .36, fov: 36, tilt: 82, sc: [.5, .26, .5, .5] },
  ]
  const tall = wide.map((k, i) => ({ ...k, sx: i === 0 ? .36 : 0, sy: i === 0 ? .24 : i === 2 ? -.04 : .44, d: k.d * (i === 0 ? 1.5 : i === 2 ? 1.37 : i < 7 ? 1.55 : 1.62), sc: [.5, i === 0 ? .2 : .18, i === 2 ? .5 : .54, i === 2 ? 0 : i === 0 ? .35 : .72] }))
  const track = { wide: keys(wide), tall: keys(tall) }
  const line = arr => s => { const i = Math.max(0, Math.min(arr.length - 2, Math.floor(s))); return mix(arr[i], arr[i + 1], clamp(s - i)) }
  const DIP = line([0, 0, .0, .035, .17, .22, .27, .34, .50, .50, .50]), BAND = line([.72, .72, .8, .55, .13, .115, .10, .09, .085, .085, .085])
  const SUNEL = line([-3, -3, -2.6, 1, -7.4, -10.2, -13, -17, -26.5, -26.5, -26]), ALT = line([0, 0, 0, 11, 62, 115, 172, 408, 412, 412, 414]), VEL = line([0, 0, 0, .5, 1.9, 2.7, 4.6, 7.6, 7.7, 7.7, 7.7]), CLK = line([-120, -40, 0, 64, 134, 197, 311, 968, 1620, 2240, 2900])
  const EVENT = ['On the pad', 'Go or no-go poll', 'Liftoff', 'Above the clouds', 'Boosters away', 'Fairing open', 'Second stage burning', 'Panels opening', 'Over India', 'Toolkit on board', 'Listening']
  const el = { clock: $('#clock'), alt: $('#alt'), altU: $('#alt-u'), vel: $('#vel'), velU: $('#vel-u'), event: $('#event') }
  const Q0 = .05, TOP = 110, BURN = 5.8 // release point, height at the end of the launch section (m), seconds to get there
  const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Z = v3(0, 0, 1), qI = new T.Quaternion(), tmp = v3(), tgt = v3(), M = new T.Matrix3()

  const earth = (heading, lat, lon) => {
    const f = v3(-Math.sin(heading), 0, -Math.cos(heading)), r = v3().crossVectors(f, v3(0, 1, 0)), a = lat * D, o = lon * D
    const Vv = v3(Math.cos(a) * Math.cos(o), Math.sin(a), -Math.cos(a) * Math.sin(o)), E = v3(-Math.sin(o), 0, -Math.cos(o)), N = v3(-Math.sin(a) * Math.cos(o), Math.cos(a), Math.sin(a) * Math.sin(o))
    const W = new T.Matrix3().set(r.x, 0, f.x, r.y, 1, f.y, r.z, 0, f.z).transpose()
    return M.set(E.x, Vv.x, N.x, E.y, Vv.y, N.y, E.z, Vv.z, N.z).multiply(W)
  }

  let cur = -1
  const stage = window.__stage = new Stage({
    canvas, maxDpr: 1.5, startScale: .95, follow: 10,
    resize(w, h) { renderer.setSize(w, h, false); post.resize(w, h); cam.aspect = w / h },
    render(st) {
      const s = st.s, t = st.t, q = st.hold('lift'), k = track[st.portrait ? 'tall' : 'wide'](s); if (window.__art) Object.assign(k, window.__art)
      // One continuous flight. Released at q = Q0, then steady acceleration to TOP metres, then on through the clouds at matching speed.
      const v = clamp(s - 2), p = s < 2 ? 0 : s > 2 ? 1 : clamp((q - Q0) / (1 - Q0)), stops = st.stops, c1 = 2 * TOP / (1 - Q0) * Math.max(.1, stops[3].a - stops[2].b) / Math.max(1, stops[2].b - stops[2].a)
      const climb = s <= 2 ? TOP * p * p : TOP + c1 * v + (1175 - TOP - c1) * v * v + (s - 2 - v) * 1100
      // The camera holds on the pad while the rocket leaves it, then tilts up and follows.
      const back = s < 2 ? 0 : s > 2 ? 1 - smooth(0, .8, v) : smooth(.02, .95, q)
      if (back > 0 || climb > 0) { k.d *= 1 + back * (st.portrait ? .38 : .85); k.el -= back * 3; const lead = st.portrait ? .22 : .29, half = k.d * Math.tan(k.fov * D / 2); k.sy += lead * (1 - Math.exp(-climb / (half * lead))) * (s > 2 ? 1 - smooth(0, .8, v) : 1) }
      if (s > 2 && !st.portrait) { const m = clamp((1.75 - st.aspect) / .5) * smooth(2, 3, s); k.sx *= 1 + .26 * m; k.d *= 1 + .12 * m } // squarer window: give the words more room
      if (s < 1 && !st.portrait) { const c = st.short * (1 - s); k.d *= 1 + .17 * c; k.sy -= .02 * c } // keep the nose clear of the menu
      if (s > 9 && !st.portrait) { const c = st.short * (s - 9); k.d *= 1 + .28 * c; k.sy += .15 * c }
      const on1 = smooth(1.45, 1.95, s) * (1 - smooth(3.3, 3.55, s)), shake = on1 * (1 - smooth(6, 80, climb)) * (st.still ? 0 : 1)
      const inSat = smooth(6.35, 7, s)

      // Attitude and staging
      rocket.rotation.set(0, 0, -k.tilt * D); rocket.rotation.y = 0
      const spin = line([.30, -.40, .20, -.35, .40, .1, .4, .4, .4, .4, .4])(s); parts.core.rotation.y = 0
      rocket.quaternion.setFromAxisAngle(Z, -k.tilt * D).multiply(new T.Quaternion().setFromAxisAngle(v3(0, 1, 0), spin + (s > 2.2 ? Math.sin(t * .15) * .06 : 0)))
      const local = v3(0, mix(k.y, parts.satY, inSat), 0).applyQuaternion(rocket.quaternion)
      rocket.position.copy(local).multiplyScalar(-1)
      const bs = smooth(3.45, 4, s) + smooth(4, 5, s) * 2.5, fl = Math.sin(t * .4) * .2
      parts.boosters.forEach(b => { b.position.set(b.sd * (1.98 + bs * 5.2), -bs * (6.5 + b.sd * .9) + (bs ? fl : 0), bs * b.sd * 1.2); b.rotation.set(bs * .10 * b.sd, 0, b.sd * bs * .30); b.visible = s < 5.2 })
      const fo = smooth(4.45, 5, s) + smooth(5, 6, s) * 3
      parts.fairing.forEach(h => { const g = h.i ? -1 : 1; h.position.set(g * fo * 3.5, CL + 3.8 + fo * .55, 0); h.rotation.z = -g * fo * .72; h.rotation.x = fo * .12 * g; h.visible = s < 6.3 })
      const cs = smooth(5.45, 6, s) + smooth(6, 6.6, s) * 3
      parts.core.position.y = -cs * 8.5; parts.core.position.x = cs * 1.2; parts.core.rotation.z = -cs * .16
      const rel = inSat + smooth(7, 8, s) * 4
      rocket.visible = s < 7.9; if (rel > 0) { tmp.set(0, -1, 0).applyQuaternion(rocket.quaternion); rocket.position.addScaledVector(tmp, rel * mix(8, 40, inSat * inSat)); }

      // Engines
      parts.boosters.forEach((b, i) => b.plumes.forEach(p => { p.u.on.value = on1; p.u.k.value = mix(.45, 1.25, smooth(0, 60, climb)) * mix(1, 1.3, smooth(2.2, 3, s)) }))
      const core = smooth(1.4, 1.75, s) * (1 - smooth(5.3, 5.5, s)); parts.corePlumes.forEach(p => { p.u.on.value = core; p.u.k.value = mix(1, 2.1, smooth(2.5, 4.5, s)); p.u.r1.value = mix(.62, 1.7, smooth(3, 5, s)) })
      const up = smooth(5.7, 5.95, s) * (1 - smooth(6.3, 6.45, s)); parts.vac.u.on.value = parts.vac2.u.on.value = up
      plumes.forEach(p => { p.mesh.visible = p.u.on.value > .002; p.u.t.value = t; p.u.floorY.value = climb < 400 ? rocket.position.y - climb - 1.62 : -1e4 })
      parts.boosters.forEach(b => b.hot.children[1].material.opacity = Math.max(on1, .25 * (1 - smooth(3.6, 4.4, s)) * (s > 3 ? 1 : 0)))

      // Satellite: rides inside the fairing, then flies on its own
      sat.group.visible = s > 4.4
      sat.group.position.copy(v3(0, parts.satY, 0).applyQuaternion(rocket.quaternion).add(rocket.position)).lerp(v3(), inSat)
      const own = new T.Quaternion().setFromEuler(new T.Euler(-.10 + Math.sin(t * .2) * .02, line([0, 0, 0, 0, 0, 0, 0, -.25, .62, -.55, .2])(s) + Math.sin(t * .13) * .05, .04))
      sat.group.quaternion.copy(rocket.quaternion).slerp(own, inSat)
      sat.group.scale.setScalar(.74)
      sat.open(smooth(6.75, 7.35, s))
      sat.dish.rotation.set(mix(0, .75, smooth(9.2, 10, s)), 0, mix(0, -.35, smooth(9.2, 10, s)) + Math.sin(t * .5) * .05 * smooth(9.5, 10, s))

      // Launch site
      site.visible = climb < 260; site.position.set(0, rocket.position.y - climb, 0)
      const lampsOn = 1 - smooth(60, 240, climb); pad.lamps.k.value = lampsOn; pad.lamps.px.value = st.h; pad.beams.k.value = lampsOn * (1 - on1 * .6)
      spots.forEach((o, i) => { o.position.set(o.x0, site.position.y - 2, o.z0); o.target.position.set(0, site.position.y + 13, 0); o.intensity = [34, 30, 14][i] * lampsOn })

      // Smoke and cloud
      const gy = rocket.position
      jets.mesh.position.set(gy.x, gy.y, gy.z); trail.mesh.position.copy(rocket.position); trail.mesh.quaternion.copy(rocket.quaternion)
      jets.u.t.value = trail.u.t.value = bank.u.t.value = t; jets.u.h.value = climb; trail.u.h.value = climb
      jets.u.on.value = on1 * (1 - smooth(60, 240, climb)); jets.mesh.visible = jets.u.on.value > .002
      trail.u.on.value = on1 * smooth(1.5, 14, climb) * mix(1, .55, smooth(2.4, 3, s)); trail.mesh.visible = trail.u.on.value > .002
      jets.u.fireK.value = trail.u.fireK.value = 1.5; jets.u.keyDir.value = trail.u.keyDir.value = bank.u.keyDir.value = Math.sin((k.az) * D) * -.78 + Math.cos(k.az * D) * .62 > 0 ? -1 : -1
      bank.u.on.value = smooth(2.3, 2.75, s) * (1 - smooth(3.3, 3.8, s)); bank.mesh.visible = bank.u.on.value > .002; bank.mesh.position.set(0, 4, 0)
      // Idle venting on the pad
      const vent = 1 - smooth(1.05, 1.45, s); if (vent > .002) { trail.mesh.visible = true; trail.u.on.value = .16 * vent; trail.u.h.value = 3.2; trail.u.fireK.value = 0 }

      // Light
      const se = SUNEL(s) * D; tmp.set(-.66 * Math.cos(se), Math.sin(se), -.75 * Math.cos(se)).normalize()
      bg.u.sun.value.copy(tmp)
      const hi = smooth(3.2, 4, s)
      sun.position.copy(tmp).multiplyScalar(60); if (s < 3.3) sun.position.y = Math.max(sun.position.y, 6)
      sun.intensity = mix(mix(1.5, 2.6, smooth(2.2, 3, s)), 5.2, hi); sun.color.set('#ff9f70').lerp(new T.Color('#ffe3c4'), hi)
      key.intensity = 2.7 * smooth(3.5, 4, s); key.position.set(Math.sin((k.az - 58) * D) * 20, 7, Math.cos((k.az - 58) * D) * 20)
      hemi.intensity = mix(mix(.55, 1.0, smooth(2.3, 3, s)), .35, hi); hemi.color.set('#7a7fd6').lerp(new T.Color('#33456f'), hi); hemi.groundColor.set('#3a2438').lerp(new T.Color('#29406f'), hi)
      scene.environment = s < 3.45 ? dusk : space; scene.environmentIntensity = s < 3.45 ? mix(.62, .9, smooth(2, 3, s)) : .95
      flame.position.copy(v3(0, -5, 1.5).applyQuaternion(rocket.quaternion).add(rocket.position)); flame.intensity = on1 * 900 * (.9 + .1 * Math.sin(t * 31) * Math.sin(t * 17)) + up * 60

      // Background
      const u = bg.u; u.t.value = t; u.orbit.value = hi; u.dip.value = DIP(s); u.H.value = 1 / Math.cos(Math.max(.02, DIP(s))) - 1; u.band.value = BAND(s); u.dim.value = mix(.44, .80, smooth(1, 3, s))
      u.ground.value = 1 - smooth(120, 420, climb); u.deck.value = smooth(2.45, 2.85, s); u.deckH.value = mix(8, 34, smooth(2.4, 3, s)); u.drift.value = t * 1.2; u.starsOn.value = mix(.10, 1, smooth(2.6, 4, s)); u.sunOn.value = smooth(3.5, 4, s); u.flame.value = on1 * lampsOn
      u.rot.value.copy(earth(14 * D, 3 + Math.sin(t * .03) * 1.4 + (s < 8 ? (s - 8) * 6 : 0), 78 + (s < 8 ? (8 - s) * 3 : 0)))

      // Camera
      const px = st.pointer.x * (st.still ? 0 : 1), py = st.pointer.y * (st.still ? 0 : 1)
      const az = (k.az + px * 5 + Math.sin(t * .09) * 1.4) * D, ee = (k.el + py * 2.6) * D, d = k.d
      cam.fov = k.fov; cam.position.set(Math.sin(az) * Math.cos(ee) * d, Math.sin(ee) * d, Math.cos(az) * Math.cos(ee) * d)
      if (shake > 0) cam.position.add(tmp.set(Math.sin(t * 47) + Math.sin(t * 29), Math.sin(t * 53) + Math.sin(t * 37), 0).multiplyScalar(.02 * shake))
      // Never sink below the pad
      const floor = site.position.y - 2.2; if (climb < 40 && cam.position.y < floor) cam.position.y = floor
      cam.lookAt(tgt.set(0, 0, 0)); cam.updateProjectionMatrix(); cam.projectionMatrix.elements[8] = -k.sx; cam.projectionMatrix.elements[9] = -k.sy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      u.camH.value = Math.max(.6, cam.position.y - site.position.y + 3.45)
      jets.u.near.value = 1
      post.render(scene, cam, { bloom: mix(.42, .30, hi), knee: 1.15, exposure: mix(1.0, .92, hi), t, sat: mix(.94, 1.05, hi), scrim: k.sc, scrimK: st.portrait ? [.3, 1] : [1, .62], scrimC: hi > .5 ? [.012, .016, .05] : [.07, .055, .17] })

      // Telemetry
      const i = Math.round(s), name = i === 2 && s <= 2 && climb < .05 ? 'Engines lit' : EVENT[i]; if (name !== cur) { cur = name; el.event.textContent = name; document.body.classList.toggle('away', i > 0) }
      const sec = Math.round(s < 2 ? CLK(s) : s < 3 ? (s === 2 ? p * BURN : mix(BURN, 64, v)) : CLK(s)), z = Math.abs(sec), p2 = n => String(n).padStart(2, '0')
      el.clock.textContent = `T${sec < 0 ? '-' : '+'}${p2(Math.floor(z / 3600))}:${p2(Math.floor(z / 60) % 60)}:${p2(z % 60)}`
      const grow = (a, b) => a * Math.pow(b / a, v), al = s <= 2 ? climb / 1000 : s < 3 ? grow(TOP / 1000, 11) : ALT(s), ve = s <= 2 ? 2 * TOP / BURN * p / 1000 : s < 3 ? grow(2 * TOP / BURN / 1000, .5) : VEL(s)
      el.alt.textContent = al < 1 ? Math.round(al * 1000) : al < 10 ? al.toFixed(1) : Math.round(al); el.altU.textContent = al < 1 ? 'm' : 'km'
      el.vel.textContent = ve < .1 ? Math.round(ve * 1000) : ve.toFixed(1); el.velU.textContent = ve < .1 ? 'm/s' : 'km/s'
    },
  })
  // Build every shader and upload every texture now, so nothing stalls once the engines light.
  await (async () => {
    scene.environment = dusk; const hidden = []; scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true } })
    const back = o => { hidden.forEach(x => { x.visible = false }); renderer.setRenderTarget(null); return o }
    try {
      renderer.setRenderTarget(post.rt); if (renderer.getContext().getExtension('KHR_parallel_shader_compile')) await Promise.race([renderer.compileAsync(scene, cam), new Promise(r => setTimeout(r, 6000))]); else renderer.compile(scene, cam)
      renderer.setRenderTarget(post.rt); renderer.setScissorTest(true); post.rt.scissor.set(0, 0, 4, 4); post.rt.scissorTest = true; renderer.setRenderTarget(post.rt); renderer.render(scene, cam); post.rt.scissorTest = false; renderer.setScissorTest(false)
    } catch (e) { console.warn(e) }
    back()
    stage.calibrate(() => { stage.s = 1.7; stage.render(stage) }) // the busiest moment: engines lit, smoke everywhere
  })()
  stage.start(); window.__ready = true

  // The visitor is the last check: pressing the button flies the launch.
  $('#go').addEventListener('click', e => {
    e.target.textContent = 'Go'
    if (stage.still) { $('#triagent').scrollIntoView(); return }
    // Move to the pad, let the engines build, then fly: steady scroll through the launch gives the rocket steady acceleration.
    const st = stage.stops, vh = innerHeight, y0 = scrollY, y1 = st[2].a - vh / 2, y2 = st[2].b - vh / 2, y3 = st[3].a - vh / 2, T0 = performance.now(); let live = true
    const A = 1.9, B = .7, C = 5.8, E = 3.5, V = (y2 - y1) / C, ease = x => x * x * x * (x * (6 * x - 15) + 10)
    const path = t => { if (t < A) return mix(y0, y1, ease(t / A)); t -= A + B; if (t < 0) return y1; if (t < C) return y1 + V * t; const x = clamp((t - C) / E), m = V * E; return y2 + m * (x * x * x - 2 * x * x + x) + (y3 - y2) * (3 * x * x - 2 * x * x * x) }
    document.documentElement.style.scrollBehavior = 'auto'
    const stop = () => { live = false; document.documentElement.style.scrollBehavior = '' ; ['wheel', 'touchstart', 'keydown'].forEach(n => removeEventListener(n, stop)) }
    ;['wheel', 'touchstart', 'keydown'].forEach(n => addEventListener(n, stop, { passive: true, once: true }))
    const step = now => { if (!live) return; const t = (now - T0) / 1000; scrollTo(0, path(t)); t < A + B + C + E ? requestAnimationFrame(step) : stop() }
    requestAnimationFrame(step)
  })
}
