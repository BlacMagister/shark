import './style.css'
import { Current } from './effects.js'
import { checkpoint, restoreHunt, forgetHunt } from './resume.js'
import { Hunt } from './hunt.js'
import { Soundscape } from './audio.js'
import { isHandheld, Helm } from './input.js'
import { readProfile, saveProfile } from './profile.js'
import { skillList, zones, types, skins } from './catalog.js'
import { icon } from './icons.js'
import * as ui from './screens.js'

const q = (s) => document.querySelector(s)
const mobile = isHandheld()
const p = readProfile()
const audio = new Soundscape(p)
const home = q('#home'),
  play = q('#play'),
  overlay = q('#overlay'),
  boot = q('#boot')
const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)')
let saved, waitingFor
let ocean,
  sim,
  mode = 'home',
  ready = false,
  oldBest = 0,
  foe = 2,
  index = 1,
  skin = p.skin
let current,
  helm,
  elapsed = 0,
  prev = 0,
  lastSave = 0,
  toastId,
  active = false
let yaw = 0,
  lean = 0,
  spin = 0,
  rotate = null,
  raf = 0,
  unlockFlag = false,
  avoidClickUntil = 0
const step = 1 / 60
let lastCheckpoint = 0
let hintUntil = -1,
  headlineUntil = -1,
  dirty = false,
  muted = null
const state = {}
const setText = (node, text) => {
  if (node.textContent !== String(text)) node.textContent = text
}
const clearInput = () => {
  helm?.release()
  rotate = null
  spin = 0
  lean = 0
}
const write = () => {
  if (dirty) {
    const ok = saveProfile(p)
    if (!ok && !unlockFlag) {
      notify('Progres hanya tersedia selama halaman ini terbuka.')
      unlockFlag = true
    }
    dirty = false
  }
}
const notify = (text, ms = 2050) => {
  const el = q('#notice')
  clearTimeout(toastId)
  el.hidden = false
  el.textContent = text
  toastId = setTimeout(() => {
    el.hidden = true
  }, ms)
}
function buzz(pattern) {
  if (p.haptics && mobile && navigator.vibrate) navigator.vibrate(pattern)
}

function render(next, animate = true) {
  if (next !== mode || !animate) clearInput()
  mode = next
  const scene = sim ? 'hunt' : ['skins', 'journal'].includes(mode) ? 'inspect' : 'home'
  document.body.dataset.world = scene
  document.body.classList.toggle('left', p.left)
  home.hidden = mode !== 'home'
  play.hidden = !sim
  play.inert = mode !== 'play'
  helm.run = mode === 'play' ? sim : null
  overlay.hidden = mode === 'play' || mode === 'home'
  overlay.className = (scene === 'inspect' ? 'clear ' : '') + (animate ? 'enter' : '')
  if (mode === 'home') home.innerHTML = ui.homepage(p, mobile, saved?.game.level)
  else home.replaceChildren()
  if (mode === 'guide') overlay.innerHTML = ui.guide()
  if (mode === 'settings') overlay.innerHTML = ui.settings(p, mobile, ocean.compat)
  if (mode === 'skins') overlay.innerHTML = ui.wardrobe(skin, p)
  if (mode === 'journal') overlay.innerHTML = ui.journal(index, p)
  if (mode === 'choice') overlay.innerHTML = ui.evolve(sim)
  if (mode === 'pause') overlay.innerHTML = ui.pause(sim)
  if (mode === 'leave') overlay.innerHTML = ui.confirmExit()
  if (mode === 'result') overlay.innerHTML = ui.result(sim, sim.score > oldBest, foe)
  if (overlay.hidden) overlay.replaceChildren()
  if (mode !== 'play') {
    write()
    checkpoint(sim, oldBest)
  }
  if (mode === 'play') updateHud()
  audio.set(!!sim && mode !== 'play')
}

function hint(message, duration = 3.9) {
  state.hint.innerHTML = message
  state.hint.hidden = false
  hintUntil = sim.clock + duration
}
function headline(title, detail, duration = 2.6) {
  state.area.innerHTML = title + '<small>' + detail + '</small>'
  state.area.hidden = false
  headlineUntil = sim.clock + duration
}

function spring(el, amount = 1.19) {
  if (prefersReduced.matches || !el.animate) return
  el.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(' + amount + ')', offset: 0.29 },
      { transform: 'scale(.954)', offset: 0.75 },
      { transform: 'scale(1)' },
    ],
    { duration: 291, easing: 'ease-out' },
  )
}

function updateHud() {
  const g = sim
  const lv = g.level
  if (Number(state.lv.textContent) !== lv) spring(state.lv.parentElement)
  setText(state.lv, lv)
  if (g.health !== state.hp || state.cap !== g.maxHealth) {
    state.hp = g.health
    state.cap = g.maxHealth
    state.hearts.innerHTML = Array.from(
      { length: g.maxHealth },
      (_, i) => `<span class="${i >= g.health ? 'spent' : ''}">${icon('heart')}</span>`,
    ).join('')
    state.hearts.setAttribute('aria-label', g.health + ' nyawa tersisa')
  }
  state.growth.style.transform = 'scaleX(' + (g.xpTarget ? Math.min(1, g.xp / g.xpTarget) : 1) + ')'
  setText(state.xp, lv === 9 ? 'Puncak' : g.xp + ' / ' + g.xpTarget + ' XP')
  if (state.score.textContent !== ui.fmt(g.score)) spring(state.score.parentElement, 1.13)
  setText(state.score, ui.fmt(g.score))
  state.combo.hidden = g.combo < 2
  if (g.combo >= 2) {
    state.combo.style.opacity = Math.min(1, g.comboTime * 1.43)
    if (state.combo.textContent !== 'Kombo ×' + g.combo) spring(state.combo)
    setText(state.combo, 'Kombo ×' + g.combo)
  }
  if (g.clock > headlineUntil) state.area.hidden = true
  if (g.clock > hintUntil) state.hint.hidden = true
  if (g.level === 9 && state.hint.hidden && mode === 'play')
    hint(
      g.boss?.stun > 0 ? 'Sentuh <b>Sang Busur</b> sekarang!' : 'Lingkari <b>Sang Busur</b> dengan jejakmu.',
      1.5,
    )
  const cool = g.player.cool
  state.timer.style.strokeDashoffset = String((cool / g.dashTime) * 100)
  if (cool <= 0 && state.dash.classList.contains('wait')) spring(state.cool)
  state.dash.classList.toggle('wait', cool > 0)
  if (cool > 0) setText(state.cool, cool.toFixed(1))
  else if (!state.cool.firstElementChild) state.cool.innerHTML = icon('dash')
}

function onEvent(e) {
  current.event(e)
  ocean.school.event(e)
  audio.sound(e.type)
  switch (e.type) {
    case 'feed': {
      p.eaten++
      const first = !p.counts[e.rank]
      p.counts[e.rank]++
      p.score = Math.max(p.score, sim.score)
      dirty = true
      if (first && e.rank > 1 && e.rank < 9) headline(types[e.rank].name, 'Tangkapan pertama', 2)
      if (p.eaten === 30) notify('Corak Senja terbuka')
      break
    }
    case 'hit':
      buzz([51, 32, 58])
      if (sim.health > 0 && sim.level < 9)
        hint('Jauhi ikan bertanda merah. Ketuk <b>Lesat</b> untuk kabur.', 2.6)
      break
    case 'heal':
      hint('Satu nyawa pulih', 1.9)
      break
    case 'level': {
      p.maxLevel = Math.max(p.maxLevel, e.level)
      dirty = true
      buzz([15, 30, 22])
      if (e.choices) {
        avoidClickUntil = performance.now() + 265
        render('choice')
      } else {
        const zone = zones[sim.zone]
        if (e.level === 7) headline(zone.name, 'Level 7 · ' + zone.depth, 3.9)
        else if (e.level === 9) {
          headline('Sang Busur', 'Penjaga palung', 3.6)
          hint('Lingkari <b>Sang Busur</b> dengan jejakmu.', 4.1)
        } else headline('Level ' + e.level, types[e.level].name + ' bisa dimakan')
      }
      break
    }
    case 'chosen':
      buzz(23)
      if (sim.level === 4) headline(zones[1].name, 'Level 4 · ' + zones[1].depth, 3.35)
      else headline(skillList[e.id].name, 'Kemampuan baru')
      if (!sim.knots && (sim.level === 2 || sim.level === 6)) hint(ui.knotLesson, 6.8)
      render('play')
      break
    case 'knot':
      if (state.hint.querySelector('.knot-lesson')) state.hint.hidden = true
      p.knots++
      dirty = true
      if (p.knots === 5) notify('Corak Ametis terbuka')
      buzz([12, 20, 18])
      if (sim.boss?.stun > 0) {
        headline('Simpul Arus', 'Sang Busur tertegun', 2.15)
        hint('Sentuh <b>Sang Busur</b> sekarang!', 3)
      } else {
        headline(
          'Simpul Arus',
          e.count ? e.count + ' ikan terjerat' : e.stunned ? 'Predator tertegun' : 'Arus terikat',
          1.8,
        )
        if (!e.count && !e.stunned && p.knots === 1) hint('Coba lingkari kawanan ikan.', 3)
      }
      break
    case 'won':
    case 'lost':
      if (e.type === 'won') p.wins++
      else foe = e.rank
      dirty = true
      avoidClickUntil = performance.now() + 345
      render('result')
      break
  }
}
function start() {
  if (!mobile) return
  if (!ready) {
    waitingFor = 'start'
    notify('Menyiapkan kawanan ikan…', 8000)
    return
  }
  if (saved) {
    sim = saved.game
    oldBest = saved.best
    saved = null
    sim.resize(innerWidth, innerHeight)
    elapsed = 0
    current.reset()
    render(sim.status === 'choice' ? 'choice' : 'play')
    headline(zones[sim.zone].name, 'Level ' + sim.level + ' · ' + zones[sim.zone].depth)
    hint(icon('hand') + 'Geser untuk melanjutkan perburuan.', 1.92)
    return
  }
  yaw = 0
  oldBest = p.score
  current.reset()
  sim = new Hunt(innerWidth, innerHeight, onEvent)
  elapsed = 0
  p.runs++
  dirty = true
  render('play')
  headline(zones[0].name, 'Level 1 · ' + zones[0].depth, 3.28)
  hint(icon('hand') + 'Tahan dan geser untuk berenang.<br>Makan ikan kecil untuk naik level.', 2.5)
  buzz(12)
}
function pause() {
  if (mode === 'play') render('pause')
}
function goHome() {
  clearInput()
  current.reset()
  if (sim) forgetHunt()
  sim = null
  elapsed = 0
  yaw = 0
  render('home')
}

async function handleAction(action) {
  const [id, value] = action.split(':')
  if (waitingFor) {
    waitingFor = null
    q('#notice').hidden = true
  }
  if (performance.now() < avoidClickUntil && (id === 'start' || id === 'learn' || id === 'home')) return
  audio.init()
  audio.sound('tap')
  switch (id) {
    case 'start':
      start()
      break
    case 'pause':
      pause()
      break
    case 'resume':
      elapsed = 0
      render('play')
      break
    case 'close':
      sim ? render('pause') : goHome()
      break
    case 'leave':
      render('leave')
      break
    case 'home':
      goHome()
      break
    case 'guide':
    case 'settings':
      render(id)
      break
    case 'journal':
    case 'skins':
      if (!ready && id === 'journal') {
        waitingFor = id
        notify('Menyiapkan jurnal…', 8000)
        return
      }
      yaw = 0
      skin = p.skin
      index = 1
      render(id)
      break
    case 'next':
    case 'prev':
    case 'page': {
      const step = id === 'next' ? 1 : -1
      if (mode === 'journal') index = value ? Number(value) : 1 + ((index - 1 + step + 9) % 9)
      else skin = value ? Number(value) : (skin + step + skins.length) % skins.length
      yaw = 0
      render(mode, false)
      break
    }
    case 'equip':
      if (skins[skin].unlocked(p)) {
        p.skin = skin
        dirty = true
        render('skins', false)
      }
      break
    case 'mute':
      if (p.music || p.sound) {
        muted = [p.music, p.sound]
        p.music = p.sound = false
      } else {
        const active = muted || [true, true]
        p.music = active[0]
        p.sound = active[1]
        audio.init()
      }
      dirty = true
      render('home', false)
      break
    case 'quality':
      p.quality = value
      ocean.setQuality(value)
      dirty = true
      render('settings', false)
      break
    case 'pref':
      if (!['music', 'sound', 'haptics', 'left'].includes(value)) return
      p[value] = !p[value]
      muted = null
      if (value === 'haptics') buzz(34)
      audio.init()
      dirty = true
      render('settings', false)
      break
    case 'learn':
      sim?.choose(value)
      break
    case 'copy': {
      const url = 'https://blacmagister.github.io/shark/'
      try {
        await navigator.clipboard.writeText(url)
        notify('Tautan disalin')
      } catch {
        window.prompt('Salin tautan Niskala', url)
      }
      break
    }
    case 'retry':
      location.reload()
      break
  }
}

function startControls() {
  play.innerHTML = ui.playUI()
  for (const key of ['lv', 'growth', 'hearts', 'score', 'xp', 'combo', 'area', 'hint', 'dash'])
    state[key] = q('#' + key)
  state.timer = state.dash.querySelector('circle')
  state.cool = state.dash.querySelector('strong')
  helm = new Helm(play, () => {
    if (sim?.dash()) buzz(14)
  })
  document.addEventListener('click', (e) => {
    const name = e.target.closest('button[data-action]')?.dataset.action
    if (name) handleAction(name)
  })
  home.addEventListener('pointerdown', (e) => {
    if (mode !== 'home' || e.target.closest('button') || prefersReduced.matches) return
    if (e.clientY < innerHeight * 0.29 || e.clientY > innerHeight * 0.699) return
    ocean.school.greet(e.clientY)
    audio.init()
    audio.sound('greet')
  })
  overlay.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('[data-turn]') || e.target.closest('button')) return
    spin = 0
    rotate = { pid: e.pointerId, ox: e.clientX, oy: e.clientY, yaw, stamp: e.timeStamp }
    overlay.setPointerCapture(e.pointerId)
  })
  overlay.addEventListener('pointermove', (e) => {
    if (rotate?.pid !== e.pointerId) return
    const next = rotate.yaw + (e.clientX - rotate.ox) * 0.015
    const velocity = ((next - yaw) * 1000) / Math.max(7, e.timeStamp - rotate.stamp)
    spin = 0.37 * spin + 0.63 * Math.max(-8, Math.min(8, velocity))
    rotate.stamp = e.timeStamp
    yaw = next
    lean = Math.max(-0.65, Math.min(0.65, (rotate.oy - e.clientY) * 0.007))
  })
  overlay.addEventListener('lostpointercapture', (e) => {
    if (rotate && e.timeStamp - rotate.stamp > 90) spin = 0
    rotate = null
  })
  window.addEventListener('resize', () => {
    clearInput()
    ocean?.resize(innerWidth, innerHeight)
    current?.resize()
    sim?.resize(innerWidth, innerHeight)
  })
  window.addEventListener('blur', pause)
  window.addEventListener('pagehide', () => {
    pause()
    write()
    checkpoint(sim, oldBest)
    audio.hide()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pause()
      write()
      audio.hide()
      prev = 0
    } else {
      audio.show()
      prev = 0
    }
  })
  window.addEventListener('pageshow', () => {
    prev = 0
    audio.show()
  })
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    if (mode === 'play') pause()
    else if (['settings', 'guide', 'leave', 'journal', 'skins'].includes(mode)) handleAction('close')
  })
}
function tick(now) {
  if (!active) return
  raf = requestAnimationFrame(tick)
  if (document.hidden) return
  // Cap the menu and frozen screens. Live input is always sampled on the next refresh.
  const stopped = !!sim && mode !== 'play'
  const delta = prev ? (now - prev) / 1000 : step
  const inspect = mode === 'journal' || mode === 'skins'
  if (
    prev &&
    delta < (stopped ? 0.12 : sim || rotate || inspect ? 0 : prefersReduced.matches ? 0.083 : 1 / 64)
  )
    return
  prev = now
  const dt = Math.min(0.12, delta)
  if (inspect && !rotate && !prefersReduced.matches) {
    lean *= Math.exp(-5.1 * dt)
    yaw += spin * dt
    spin *= Math.exp(-4.25 * dt)
  }
  if (mode === 'play' && sim) {
    elapsed += dt
    while (elapsed >= step && mode === 'play') {
      sim.step(step)
      elapsed -= step
    }
    sim.interpolation = Math.min(1, elapsed / step)
    updateHud()
    if (dirty && now - lastSave > 995) {
      write()
      lastSave = now
    }
    if (now - lastCheckpoint > 2350) {
      checkpoint(sim, oldBest)
      lastCheckpoint = now
    }
    if (sim.started) ocean.observe(delta)
  }
  audio.advance(sim)
  ocean.draw(dt, {
    run: sim,
    mode,
    halt: stopped,
    skin: mode === 'skins' ? skin : p.skin,
    index: mode === 'journal' ? index : 0,
    drag: yaw,
    lean,
    reduced: prefersReduced.matches,
  })
  if (sim && !stopped) current.draw(dt, sim, p.skin, ocean.school)
}
function failure(message, error) {
  console.error(error)
  active = false
  cancelAnimationFrame(raf)
  boot.hidden = false
  boot.classList.remove('done')
  q('#progress').textContent = message
  if (!boot.querySelector('button')) {
    const btn = document.createElement('button')
    btn.className = 'text-btn'
    btn.textContent = 'Muat Ulang'
    btn.onclick = () => location.reload()
    boot.append(btn)
  }
}
async function bootGame() {
  document.body.classList.add(mobile ? 'mobile' : 'desktop')
  current = new Current(q('#effects'))
  startControls()
  const canvas = q('#ocean')
  let context
  try {
    context = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    })
  } catch {
    /* Some WebViews block WebGL contexts. */
  }
  try {
    if (context) {
      const { Ocean } = await import('./ocean.js')
      ocean = new Ocean(canvas, p.quality, { context })
    } else {
      const { SoftwareOcean } = await import('./compat.js')
      ocean = new SoftwareOcean(canvas, p.quality)
    }
  } catch (err) {
    failure('Grafis belum siap. Periksa koneksi lalu coba lagi.', err)
    return
  }
  q('#ocean').addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    pause()
    write()
    active = false
    cancelAnimationFrame(raf)
    notify('Grafis terhenti. Menyambungkan kembali…', 5000)
  })
  q('#ocean').addEventListener('webglcontextrestored', () => {
    active = true
    prev = 0
    raf = requestAnimationFrame(tick)
  })
  try {
    if (mobile) saved = restoreHunt(innerWidth, innerHeight, onEvent)
    await ocean.init()
    render('home')
    active = true
    tick(performance.now())
    const all = ocean.fauna()
    boot.classList.add('done')
    setTimeout(() => {
      if (active) boot.hidden = true
    }, 500)
    await all
    ready = true
    // Keep the first frame independent of optional offline storage.
    if (import.meta.env.PROD && mobile && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {})
    }
    if (waitingFor && mode === 'home') handleAction(waitingFor)
  } catch (err) {
    failure('Laut belum bisa dibentuk. Coba lagi.', err)
  }
}
bootGame()
