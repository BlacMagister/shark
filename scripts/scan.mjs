import QRCode from 'qrcode'
import { writeFile } from 'node:fs/promises'

const address = 'https://blacmagister.github.io/shark/'
const svg = await QRCode.toString(address, {
  type: 'svg',
  errorCorrectionLevel: 'Q',
  margin: 3,
  color: { dark: '#00283e', light: '#fffdf2' },
})
await writeFile('public/scan.svg', svg)
