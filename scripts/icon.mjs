// Draw a small CRT with a yellow favorite star at each native Windows icon size.
const pixels = [
  '.wwwwwwwwwwwwws.',
  '.wcccccccccccck.',
  '.wskkkkkkkkkkwk.',
  '.wkbBBBBYBBBbwk.',
  '.wkbBBBYYBBBbwk.',
  '.wkbBYYYYYYBbwk.',
  '.wkbBBYYYYBBbwk.',
  '.wkbBBYBBYBBbwk.',
  '.wkbbbbbbbbbbwk.',
  '.wwwwwwwwwwwwwk.',
  '.wcccccccccGcck.',
  '.skkkkkkkkkkkkk.',
  '.....sccck......',
  '...wwwwwwwws....',
  '...sccccccck....',
  '...kkkkkkkkk....',
]
const colors = {
  w: 0xffffffff,
  s: 0xff666666,
  c: 0xffc0c0c0,
  k: 0xff111111,
  b: 0xff000080,
  B: 0xff0946ad,
  Y: 0xffffcd00,
  G: 0xff00a049,
}
export function icon() {
  const sizes = [16, 32, 48, 64, 128, 256]
  const header = Buffer.alloc(6 + 16 * sizes.length)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  let offset = header.length
  const images = sizes.map((size, i) => {
    const stride = Math.ceil(size / 32) * 4
    const image = Buffer.alloc(40 + 4 * size * size + size * stride)
    image.writeUInt32LE(40, 0)
    image.writeUInt32LE(size, 4)
    image.writeUInt32LE(2 * size, 8)
    image.writeUInt16LE(1, 12)
    image.writeUInt16LE(32, 14)
    image.writeUInt32LE(size * size * 4, 20)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const color = colors[pixels[15 - Math.floor((y * 16) / size)][Math.floor((x * 16) / size)]]
        if (color) image.writeUInt32LE(color, 40 + 4 * (y * size + x))
        else image[40 + size * size * 4 + y * stride + (x >> 3)] |= 0x80 >> (x % 8)
      }
    const entry = 6 + 16 * i
    header[entry] = header[entry + 1] = size % 256
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(image.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += image.length
    return image
  })
  return Buffer.concat([header, ...images])
}
export function iconBitmap(size) {
  const data = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const color = colors[pixels[Math.floor((y * 16) / size)][Math.floor((x * 16) / size)]]
      if (color) data.writeUInt32LE(color, 4 * (y * size + x))
    }
  return data
}
