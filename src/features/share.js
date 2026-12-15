// Draw only the chosen post. Device scaling and the scroll position don't affect the export.
export async function share(post, call) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const blocks = []
  let y = 78
  function add(text, size = 17, bold = false, color = '#161616') {
    const font = (bold ? 'bold ' : '') + size + 'px SimSun, sans-serif'
    ctx.font = font
    for (const paragraph of text.split('\n')) {
      let line = ''
      for (const char of paragraph) {
        if (ctx.measureText(line + char).width > 580) {
          blocks.push({ line, font, color, y })
          y += size + 10
          line = ''
        }
        line += char
      }
      blocks.push({ line, font, color, y })
      y += size + 10
    }
  }
  for (const item of [post, post.quote].filter(Boolean)) {
    if (item.user) add('@' + item.user.name, 20, true, '#000080')
    const text = item.long ? await call('longText', { mid: item.id }) : item.text
    add(text || '')
    y += 6
    const urls = item.pics || []
    const cols = Math.min(3, urls.length)
    for (let i = 0; i < urls.length; i++) {
      const image = new Image()
      image.src =
        urls[i].startsWith('./demo/') || urls[i].startsWith('data:image/')
          ? urls[i]
          : await call('sharePhoto', { url: urls[i] })
      await image.decode().catch(() => {
        throw Error('无法读取配图，请重试')
      })
      const w = (580 - (cols - 1) * 6) / cols
      const h = cols === 1 ? Math.min(700, (w * image.height) / image.width) : w
      const scale = Math.min(w / image.width, h / image.height)
      blocks.push({
        image,
        x: 30 + (i % cols) * (w + 6) + (w - image.width * scale) / 2,
        y: y + (h - image.height * scale) / 2,
        w: image.width * scale,
        h: image.height * scale,
      })
      if (i % cols === cols - 1 || i === urls.length - 1) y += h + 6
    }
    y += 12
  }
  add(post.url ? '查看原文　' + post.url : '演示微博 · 无公开链接', 15, true, '#000080')
  if (y > 7800) throw Error('内容太长，无法生成单张截图')
  canvas.width = 1280
  canvas.height = (y + 23) * 2
  ctx.scale(2, 2)
  const fill = (color, x, t, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(x, t, w, h)
  }
  function frame(x, t, w, h, inside, sunken = false) {
    // Match the two one-pixel bevels of --up and --down in classic.css.
    fill(sunken ? '#808080' : 'white', x, t, w, h)
    fill(sunken ? 'white' : 'black', x + 1, t + 1, w - 1, h - 1)
    fill(sunken ? 'black' : '#dfdfdf', x + 1, t + 1, w - 2, h - 2)
    fill(sunken ? '#dfdfdf' : '#808080', x + 2, t + 2, w - 3, h - 3)
    fill(inside, x + 2, t + 2, w - 4, h - 4)
  }
  frame(0, 0, 640, y + 23, '#c0c0c0')
  const blue = ctx.createLinearGradient(6, 6, 634, 6)
  blue.addColorStop(0, '#000080')
  blue.addColorStop(1, '#1084d0')
  fill(blue, 6, 6, 628, 33)
  ctx.fillStyle = 'white'
  ctx.font = 'bold 17px SimSun'
  ctx.fillText('微博 98  ·  ' + post.user.name, 16, 29, 530)
  // Draw the window controls on the pixel grid, independent of installed fonts.
  const face = '#c0c0c0'
  const left = 550
  const step = 27
  for (let i = 0; i < 3; i++) frame(left + i * step, 10, 25, 24, face)
  const iconX = left + (25 - 12) / 2
  fill('black', iconX, 25, 12, 3)
  fill('black', iconX + step, 17, 12, 11)
  fill(face, iconX + step + 1, 20, 10, 7)
  const closeX = iconX + 2 * step
  for (let row = 0; row < 10; row++) {
    fill('black', closeX + row, 17 + row, 3, 1)
    fill('black', closeX + 9 - row, 17 + row, 3, 1)
  }
  frame(10, 46, 620, y - 35, '#fff', true)
  for (const b of blocks) {
    if (b.image) ctx.drawImage(b.image, b.x, b.y, b.w, b.h)
    else {
      ctx.font = b.font
      ctx.fillStyle = b.color
      ctx.fillText(b.line, 30, b.y)
    }
  }
  await call('copyImage', { image: canvas.toDataURL() })
}
