import { icon } from './icons.js'
import { paths, skillList, skins, types, zones } from './catalog.js'

export const fmt = (n) => n.toLocaleString('id-ID')
const btn = (id, label, i, extra = '') =>
  `<button class="round ${extra}" data-action="${id}" aria-label="${label}" title="${label}">${icon(i)}</button>`
const action = (id, label, i = 'play') =>
  `<button class="action" data-action="${id}"><span>${i ? icon(i) : ''}${label}</span></button>`
const close = () => btn('close', 'Tutup', 'close', 'corner')
const title = (tag, heading) => `<div class="tag">${tag}</div><h2>${heading}</h2>`
const topRule = '<span class="rule"><b></b></span>'
const pin = (id, label, i) =>
  `<button class="pin" data-action="${id}"><span class="round">${icon(i)}</span>${label}</button>`
export const logo = `<div class="logo">
    <img class="crest" src="./crest.svg" alt="">
    <h1><img class="word" src="./niskala.svg" alt="Niskala"></h1>
    <div class="subtitle">${topRule}<strong>Simpul Arus</strong>${topRule}</div>
  </div>`

export function homepage(profile, mobile, resume) {
  return `
  <div class="home-top">
    ${mobile ? `<div class="record">${icon('cup')}<div><small>Rekor</small><b>${fmt(profile.score)}</b></div></div>` : ''}
    <div class="quick">
      ${btn('mute', 'Suara', profile.music || profile.sound ? 'sound' : 'mute')}
      ${btn('settings', 'Pengaturan', 'gear')}
    </div>
  </div>
  <div class="identity">
    ${logo}
    ${
      mobile
        ? ''
        : `<div class="scan">
      <div class="qr"><img src="./scan.svg" alt="Kode QR Niskala"></div>
      <div class="scan-note"><h2>Main di ponsel</h2>
      <p>Pindai kode untuk bermain<br>di Android atau iOS.</p>
      <button data-action="copy" class="copy">${icon('copy')}Salin tautan</button></div>
    </div>`
    }
  </div>
  <div class="dock">
    ${mobile ? action('start', resume ? 'Lanjut Lv. ' + resume : 'Mulai Berburu') : ''}
    <nav aria-label="Menu">
      ${pin('journal', 'Jurnal Laut', 'journal')}
      ${pin('skins', 'Corak', 'skin')}
      ${pin('guide', 'Cara Main', 'help')}
    </nav>
  </div>`
}

export const playUI = () => `
  <div class="hud">
    <div class="vitals">
      <div class="lv-circle"><small>LV</small><strong id="lv">1</strong></div>
      <div class="hpbar">
        <div id="hearts"></div>
        <div class="meter"><div id="growth"></div></div>
        <strong id="xp"></strong>
      </div>
    </div>
    <div class="hud-right"><div class="score-block"><small>Skor</small><b id="score">0</b></div>
    ${btn('pause', 'Jeda', 'pause')}</div>
  </div>
  <div id="area" hidden></div>
  <div id="combo" hidden></div>
  <div id="hint" hidden></div>
  <div id="joy" aria-hidden="true"><div class="stick"></div></div>
  <button data-action="dash" id="dash" aria-label="Melesat">
    <svg viewBox="0 0 70 70" class="timer" aria-hidden="true"><circle cx="35" cy="35" r="32" pathLength="100"/></svg>
    <strong>${icon('dash')}</strong><small>Lesat</small>
  </button>`

function option(p, key, caption, description = '') {
  return `<button data-action="pref:${key}" class="pref" role="switch" aria-checked="${p[key]}">
    <span>${caption}${description ? `<small>${description}</small>` : ''}</span><i></i></button>`
}
export function settings(p, mobile, compat = false) {
  return `<section class="panel settings">${close()}${title('Niskala', 'Pengaturan')}
    <div class="pref-group">
      ${option(p, 'music', 'Musik')}
      ${option(p, 'sound', 'Suara laut & efek')}
      ${mobile && 'vibrate' in navigator ? option(p, 'haptics', 'Getaran') : ''}
      ${mobile ? option(p, 'left', 'Mode kidal', 'Tombol lesat di sebelah kiri.') : ''}
      <h3>Kualitas grafis</h3>
      <div class="segments">
        ${[
          ['low', 'Hemat'],
          ['auto', 'Otomatis'],
          ['ultra', 'Ultra'],
        ]
          .map(
            ([id, name]) =>
              `<button data-action="quality:${id}" aria-pressed="${p.quality === id}">${name}</button>`,
          )
          .join('')}
      </div>
      <p class="caption">${compat ? 'Mode 3D ringan aktif. Kualitas mengatur ketajaman tampilan.' : p.quality === 'auto' ? 'Resolusi dan bayangan mengikuti kinerja perangkat.' : p.quality === 'low' ? 'Resolusi lebih ringan tanpa bayangan dinamis.' : 'Detail dan bayangan tertinggi. Lebih boros baterai.'}</p>
    </div>
    <button class="text-btn" data-action="close">Selesai</button>
  </section>`
}
export const knotLesson = `<span class="knot-lesson">
  <svg viewBox="0 0 56 56" aria-hidden="true">
    <circle cx="28" cy="28" r="22" fill="#00475b" stroke="#77efeb55" stroke-dasharray="2 4"/>
    <g fill="#ffda8b">
      <path d="M14 19l4 2q6-5 12 0-6 6-12 1l-4 2z"/>
      <path d="M26 26l4 2q6-5 12 0-6 6-12 1l-4 2z"/>
      <path d="M16 32l4 2q6-5 12 0-6 6-12 1l-4 2z"/>
    </g>
    <circle class="knot-path" cx="28" cy="28" r="22" fill="none" stroke="#70fff1" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="138.23"/>
    <path class="knot-point" fill="#fff" d="M50 13l-5 12 5-3 5 3z" />
  </svg>
  <span><b>Simpul Arus</b><br>Putar arah renang sampai hiu memotong jejaknya.</span>
</span>`

export function guide() {
  const chapters = [
    [
      'hand',
      'Arahkan hiu',
      'Tahan dan geser di mana saja. Sentuh ikan kecil untuk memakannya dan naik level.',
    ],
    [
      'dash',
      'Hindari tanda merah',
      'Ketuk Lesat untuk kabur dari ikan yang lebih besar. Kamu punya tiga nyawa.',
    ],
    [
      'knot',
      'Buat Simpul Arus',
      'Berenang melingkar sampai memotong jejakmu. Mangsa memberi 50% XP ekstra dan predator tertegun. Jerat tiga ikan untuk memulihkan satu nyawa.',
    ],
    [
      'fin',
      'Temukan Sang Busur',
      'Capai level 9, kurung penjaga palung dengan simpul, lalu gigit sebelum ia sadar.',
    ],
  ]
  return `<section class="panel guide">${close()}${title('Simpul Arus', 'Cara Main')}
    <div class="chapters">${chapters.map(([i, a, b]) => `<article><span>${icon(i)}</span><div><h3>${a}</h3><p>${b}</p></div></article>`).join('')}</div>
    <button class="text-btn" data-action="close">Mengerti</button>
  </section>`
}

export function journal(index, p) {
  const type = types[index]
  const count = p.counts[index]
  return `<section class="inspect">
    ${close()}<div class="collection-title">${title('Catatan perburuan', 'Jurnal Laut')}</div>
    <div class="turntable" data-turn aria-label="Geser untuk memutar model">
      ${btn('prev', 'Ikan sebelumnya', 'back')}
      ${btn('next', 'Ikan berikutnya', 'next')}
    </div>
    <div class="notes">
      <div class="tag">Spesies ${String(index).padStart(2, '0')} / 09</div>
      <h2>${type.name}</h2>
      <div class="meta"><span>Lv. ${index}</span><span>${type.xp} XP</span><span>${fmt(count)} tangkapan</span></div>
      <p>${type.story}</p>
      <div class="pages">${types
        .slice(1)
        .map(
          (_, i) =>
            `<button data-action="page:${i + 1}" aria-label="Spesies ${i + 1}" aria-pressed="${i + 1 === index}"></button>`,
        )
        .join('')}</div>
    </div>
  </section>`
}

export function wardrobe(index, p) {
  const item = skins[index]
  const unlocked = item.unlocked(p)
  return `<section class="inspect">
    ${close()}<div class="collection-title">${title('Niskala', 'Corak Hiu')}</div>
    <div class="turntable" data-turn aria-label="Geser untuk memutar hiu">
      ${btn('prev', 'Corak sebelumnya', 'back')}
      ${btn('next', 'Corak berikutnya', 'next')}
    </div>
    <div class="notes">
      <div class="tag">${skins.filter((s) => s.unlocked(p)).length} dari 4 terbuka</div>
      <h2>${item.name}</h2>
      <div class="swatches">${skins.map((s, i) => `<button style="--swatch:${s.color}" aria-pressed="${index === i}" aria-label="${s.name}" data-action="page:${i}"><i>${p.skin === i ? icon('check') : !s.unlocked(p) ? icon('lock') : ''}</i></button>`).join('')}</div>
      ${
        unlocked
          ? index === p.skin
            ? `<span class="active-note">${icon('check')} Dipakai</span>`
            : action('equip', 'Pakai Corak', 'skin')
          : `<span class="active-note">${icon('lock')}${item.hint}</span>`
      }
    </div>
  </section>`
}

export function evolve(run) {
  const skills = paths[run.level]
  return `<section class="panel choice">
    <div class="level-orb">${run.level}</div>
    ${title('Naik level', 'Pilih Kemampuan')}
    <p class="unlock">Sekarang kamu bisa memangsa <b>${types[run.level].name}</b>.</p>
    <div class="offers">${skills
      .map((id) => {
        const s = skillList[id]
        return `<button data-action="learn:${id}"><span>${icon(s.icon)}</span>
        <div><h3>${s.name}</h3><p>${s.detail}</p></div>${icon('next')}</button>`
      })
      .join('')}</div>
  </section>`
}
export function pause(run) {
  return `<section class="panel paused">
    ${title(zones[run.zone].name, 'Jeda')}
    <div class="meta"><span>Level ${run.level}</span><span>${fmt(run.score)} poin</span></div>
    ${run.skills.size ? `<div class="skill-row">${[...run.skills].map((id) => `<span>${icon(skillList[id].icon)} ${skillList[id].name}</span>`).join('')}</div>` : ''}
    ${action('resume', 'Lanjutkan')}
    <div class="pause-tools"><button class="text-btn" data-action="guide">Cara Main</button><button class="text-btn" data-action="settings">Pengaturan</button></div>
    <button class="text-btn quiet" data-action="leave">Akhiri perburuan</button>
  </section>`
}
export function confirmExit() {
  return `<section class="panel leave">
    ${title('Menu utama', 'Akhiri perburuan?')}
    <p>Rekor dan jurnal tersimpan. Perburuan berikutnya dimulai dari level 1.</p>
    ${action('resume', 'Lanjutkan')}
    <button class="text-btn" data-action="home">Ya, kembali ke menu</button>
  </section>`
}
export function result(run, best, foe) {
  const won = run.status === 'won'
  const stats = [
    ['Level', run.level],
    ['Ikan', run.eaten],
    ['Simpul', run.knots],
    ['Kombo', '×' + run.maxCombo],
  ]
  return `<section class="panel result ${won ? 'won' : 'lost'}">
    ${title(won ? 'Sang Busur tertangkap' : zones[run.zone].name, won ? 'Penguasa Laut' : 'Perburuan Usai')}
    <p class="caption">${won ? 'Corak Surya kini bisa kamu pakai.' : 'Kamu disergap ' + types[foe].name + '.'}</p>
    <div class="big-score">${fmt(run.score)}</div>
    <div class="tag">${best ? 'Rekor baru' : 'Skor akhir'}</div>
    <div class="stats">${stats.map(([label, value]) => `<div><b>${value}</b><small>${label}</small></div>`).join('')}</div>
    ${action('start', 'Main Lagi')}
    <button class="text-btn" data-action="home">Menu utama</button>
  </section>`
}
