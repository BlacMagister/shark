// Indexed by level. The same data drives combat, the journal and the renderer.
export const types = [
  {
    id: 'Niskala',
    name: 'Hiu Niskala',
    story: 'Setiap bintik di tubuhmu menyimpan cahaya laut. Jejak cahayanya bisa mengikat arus.',
  },
  {
    id: 'Teri',
    name: 'Teri Kilau',
    xp: 9,
    speed: 68,
    story: 'Rombongan kecil ini berenang rapat. Kepung seluruh kawanan dengan satu simpul.',
  },
  {
    id: 'Kepe',
    name: 'Kepe Senja',
    xp: 14,
    speed: 72,
    story: 'Belang emasnya menyala di antara karang. Ia suka berbalik arah saat dikejar.',
  },
  {
    id: 'Botana',
    name: 'Botana Biru',
    xp: 20,
    speed: 98,
    story: 'Sirip kuningnya memberi dorongan tiba-tiba. Dekati dari samping, lalu melesat.',
  },
  {
    id: 'Cakalang',
    name: 'Cakalang Perak',
    xp: 26,
    speed: 113,
    story: 'Pemburu laut lepas ini berenang lurus dengan cepat. Potong jalurnya dari depan.',
  },
  {
    id: 'Lepu',
    name: 'Lepu Api',
    xp: 33,
    speed: 64,
    story: 'Duri merahnya menyerupai cabang koral. Ia lamban, tetapi sulit dibedakan dari terumbu.',
  },
  {
    id: 'Napoleon',
    name: 'Napoleon Giok',
    xp: 41,
    speed: 79,
    story: 'Sisik giok memantulkan cahaya di sela batu. Tubuh besarnya memberi banyak XP.',
  },
  {
    id: 'Barakuda',
    name: 'Barakuda Ungu',
    xp: 49,
    speed: 132,
    story: 'Matanya memerah sebelum menyergap. Belok tajam saat tanda bahaya muncul.',
  },
  {
    id: 'Bara',
    name: 'Hiu Bara',
    xp: 61,
    speed: 121,
    story: 'Pemburu berbintik merah ini menjaga tepi palung. Saat terancam, kurung ia dengan simpul.',
  },
  {
    id: 'Busur',
    name: 'Sang Busur',
    xp: 150,
    speed: 98,
    story:
      'Penjaga palung kebal terhadap gigitan. Bentuk simpul di sekelilingnya, lalu sentuh ia saat tertegun.',
  },
]
export const zones = [
  { name: 'Teluk Cahaya', depth: '8 m', file: 'teluk' },
  { name: 'Gerbang Karang', depth: '42 m', file: 'gerbang' },
  { name: 'Palung Nyala', depth: '280 m', file: 'palung' },
]
export const skillList = {
  trail: { name: 'Sulur cahaya', detail: 'Jejak simpul bertahan 2 detik lebih lama.', icon: 'knot' },
  dash: { name: 'Sirip kilat', detail: 'Waktu tunggu lesatan berkurang 40%.', icon: 'dash' },
  armor: { name: 'Sisik mutiara', detail: 'Tambah satu nyawa dan pulihkan semua nyawa.', icon: 'shield' },
  jaw: { name: 'Rahang arus', detail: 'Jangkauan gigitan bertambah 45%.', icon: 'bite' },
  tide: { name: 'Pasang raya', detail: 'XP dari setiap mangsa bertambah 25%.', icon: 'wave' },
  echo: { name: 'Gema palung', detail: 'Simpul menjerat ikan di sekitar tepinya juga.', icon: 'sonar' },
  swift: { name: 'Ekor sabit', detail: 'Kecepatan renang bertambah 18%.', icon: 'fin' },
  leech: { name: 'Nadi karang', detail: 'Makan 6 ikan untuk memulihkan satu nyawa.', icon: 'heart' },
}
export const paths = { 2: ['trail', 'dash'], 4: ['armor', 'jaw'], 6: ['tide', 'swift'], 8: ['echo', 'leech'] }
export const skins = [
  { name: 'Pendar', color: '#5cf9ff', hint: 'Corak awal', unlocked: () => true },
  { name: 'Senja', color: '#ff825d', hint: 'Makan 30 ikan', unlocked: (r) => r.eaten >= 30 },
  { name: 'Ametis', color: '#c09bff', hint: 'Bentuk 5 simpul', unlocked: (r) => r.knots >= 5 },
  { name: 'Surya', color: '#ffcf5d', hint: 'Taklukkan Sang Busur', unlocked: (r) => r.wins > 0 },
]
