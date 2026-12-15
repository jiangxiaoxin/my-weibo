import assert from 'node:assert/strict'

export async function checkImagePreview(page) {
  const viewer = page.locator('.viewer')
  const image = viewer.locator('img')
  const scrollTop = () => page.locator('.detail').evaluate((el) => el.scrollTop)
  const originalScroll = await scrollTop()
  await image.evaluate((el) => el.decode())
  const initial = await image.boundingBox()
  const x = Math.round(initial.x + initial.width * 0.65)
  const y = Math.round(initial.y + initial.height * 0.4)
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1, `Expected ${a} to be near ${b}`)
  await page.mouse.move(x, y)
  await page.mouse.wheel(0, -120)
  await page.waitForFunction(
    (width) => document.querySelector('.viewer img').getBoundingClientRect().width > width,
    initial.width + 1,
  )
  const zoomed = await image.boundingBox()
  const ratio = zoomed.width / initial.width
  near(zoomed.x + (x - initial.x) * ratio, x)
  near(zoomed.y + (y - initial.y) * ratio, y)

  await page.mouse.down()
  await page.mouse.move(x + 47, y - 23, { steps: 5 })
  await page.mouse.up()
  assert.ok(await viewer.isVisible(), '拖动松手后预览保持打开')
  const moved = await image.boundingBox()
  near(moved.x - zoomed.x, 47)
  near(moved.y - zoomed.y, -23)
  await viewer.screenshot({ path: 'test-results/image-preview.png' })

  await page.mouse.wheel(0, 120)
  await page.waitForFunction(
    (width) => document.querySelector('.viewer img').getBoundingClientRect().width < width,
    zoomed.width - 1,
  )
  await viewer.getByRole('button', { name: '放大' }).click()
  assert.ok((await image.boundingBox()).width > initial.width)
  await viewer.getByRole('button', { name: '复位' }).click()
  assert.deepEqual(await image.boundingBox(), initial)
  assert.equal(await scrollTop(), originalScroll)

  const rightEdge = await page.evaluate(() => window.innerWidth - 1)
  await page.mouse.move(initial.x + 8, y)
  await page.mouse.down()
  await page.mouse.move(rightEdge, y, { steps: 5 })
  await page.mouse.up()
  const clipped = await image.boundingBox()
  assert.ok(
    clipped.x > initial.x && clipped.x < initial.x + initial.width,
    '移出弹框仍能看到部分图片',
  )
  await page.mouse.move(x, y)
  assert.deepEqual(await image.boundingBox(), clipped, '在弹框外松手后停止拖动')
  await viewer.getByRole('button', { name: '复位' }).click()
  await image.click()
  await viewer.waitFor({ state: 'hidden' })
  await page.locator('.photos button').first().click()
  await viewer.getByRole('button', { name: '缩小' }).click()
  assert.ok((await image.boundingBox()).width < initial.width)
  await page.keyboard.press('Escape')
  await viewer.waitFor({ state: 'hidden' })
}
