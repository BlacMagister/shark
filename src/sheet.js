// Each file has eight rendered swim phases above sixteen turntable views.
// Large hero views use half-resolution for the bottom two rows.
export function sheet(id) {
  const hero = id.startsWith('Niskala')
  const tall = ['Kepe', 'Botana', 'Napoleon', 'Lepu'].includes(id)
  const w = hero ? 608 : 248,
    h = hero ? 318 : tall ? 228 : 148
  return {
    w,
    h,
    width: w * 4,
    height: h * (hero ? 3 : 6),
    hero,
    tall,
    fieldWidth: id === 'Busur' ? 2.84 : 2.38,
  }
}
export function frameOf(grid, n) {
  const { w, h, hero } = grid
  if (hero && n >= 8) {
    return [(((n - 8) % 8) * w) / 2, 2 * h + (Math.floor((n - 8) / 8) * h) / 2, w / 2, h / 2]
  }
  return [(n % 4) * w, Math.floor(n / 4) * h, w, h]
}
