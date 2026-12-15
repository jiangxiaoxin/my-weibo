import assert from 'node:assert/strict'
import { resolve } from 'node:path'

const photos = [0, 1, 2].map((i) => resolve('public/demo/' + i + '.jpg'))
const button = (p, name) => p.getByRole('button', { name, exact: true })
async function choose(p, files) {
  const picker = p.waitForEvent('filechooser')
  await button(p, '添加图片').click()
  const dialog = await picker
  assert.equal(dialog.isMultiple(), true)
  await dialog.setFiles(files)
  await p.locator('.picker button:enabled, .attachments .thumb:enabled').first().waitFor()
}

export async function checkLocalImages(app, p, checkDialog) {
  await button(p, '发微博').click()
  const dialog = p.locator('.dialog')
  const tiles = dialog.locator('.thumb img')
  await choose(p, {
    name: '损坏.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from([255, 216, 255]),
  })
  await dialog.getByText(/读取失败/).waitFor()
  assert.equal(await tiles.count(), 0)
  await choose(p, photos)
  assert.equal(await tiles.count(), 3)
  await choose(p, Array(8).fill(photos[0]))
  await dialog.getByText(/还能添加 6 张/).waitFor()
  assert.equal(await tiles.count(), 3)
  await button(p, '移除第 2 张图片').click()
  await dialog.locator('.buttons button:last-child:focus').waitFor()
  await p.keyboard.press('Enter')
  assert.equal(await tiles.count(), 3)
  await button(p, '移除第 2 张图片').click()
  await button(p, '移除图片').click()
  assert.equal(await tiles.count(), 2)
  assert.equal(await dialog.locator('.thumb').last().getAttribute('title'), '2.jpg')
  await button(p, '取消').click()
  await button(p, '继续编辑').click()
  assert.equal(await tiles.count(), 2)
  await button(p, '下一步').click()
  assert.equal(await dialog.locator('.review').innerText(), '分享图片')
  await button(p, '返回编辑').click()
  await p.fill('textarea', '周末的风景')
  await choose(p, photos[1])
  await checkDialog()
  await dialog.screenshot({ path: 'test-results/compose-images.png' })
  await button(p, '下一步').click()
  assert.equal(await tiles.count(), 3)
  assert.equal(await dialog.locator('.remove').count(), 0)
  await tiles.first().click()
  await p.locator('.viewer img').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('.viewer').waitFor({ state: 'detached' })
  assert.equal(await dialog.locator('.review').innerText(), '周末的风景')
  await button(p, '确认发送').click()
  await p.locator('article').filter({ hasText: '周末的风景' }).first().click()
  assert.equal(await p.locator('.detail .photos img').count(), 3)
  await button(p, '分享').click()
  await p.getByText(/分享图片已复制/).waitFor()
  await button(p, '发微博').click()
  assert.equal(await tiles.count(), 0)
  await choose(p, [...photos, ...photos, ...photos])
  assert.equal(await tiles.count(), 9)
  assert.ok(await button(p, '添加图片').isDisabled())
  await checkDialog()
  assert.ok(await dialog.locator('.content').evaluate((el) => el.scrollHeight <= el.clientHeight))
  // Cancel the exit prompt in the disposable test process without opening a native dialog.
  await app.evaluate(({ dialog }) => {
    const original = dialog.showMessageBoxSync
    dialog.showMessageBoxSync = (_owner, options) => {
      globalThis.exitPrompt = options
      dialog.showMessageBoxSync = original
      return options.cancelId
    }
  })
  await p.evaluate(() => window.desktop.window('quit'))
  const prompt = await app.evaluate(() => globalThis.exitPrompt)
  assert.equal(prompt.buttons[prompt.defaultId], '取消')
  assert.equal(await tiles.count(), 9)
  await button(p, '取消').click()
  await button(p, '丢弃草稿').click()
  await dialog.waitFor({ state: 'detached' })
  console.log('Local photo selection, removal, preview, demo publishing and sharing passed')
}

export async function checkImageSubmission(app, p) {
  // The account is already a fixture. Replace only its writes and keep every request offline.
  await app.evaluate(({ session }) => {
    const wb = session.fromPartition('persist:weibo-account')
    const previous = wb.fetch
    globalThis.restoreWrites = () => {
      wb.fetch = previous
    }
    globalThis.testUploads = []
    wb.fetch = async (url, options) => {
      if (options.method !== 'POST') return previous(url, options)
      const calls = globalThis.testUploads
      if (new URL(url).hostname === 'picupload.weibo.com') {
        calls.push(options.body.byteLength)
        if (calls.length === 2) return Response.json({ ok: 0 })
        return Response.json({ pic: { pid: 'photo' + calls.length } })
      }
      const form = new URLSearchParams(options.body)
      calls.push({ text: form.get('content'), pics: JSON.parse(form.get('pic_id')) })
      return Response.json({ ok: 1 })
    }
  })
  const writes = () => app.evaluate(() => globalThis.testUploads)
  await button(p, '发微博').click()
  await p.fill('textarea', '图片失败保留草稿')
  await choose(p, photos.slice(0, 2))
  await button(p, '下一步').click()
  await button(p, '返回编辑').click()
  assert.deepEqual(await writes(), [])
  await button(p, '下一步').click()
  await button(p, '确认发送').click()
  await p.getByText(/第 2 张图片上传失败/).waitFor()
  assert.equal(await p.inputValue('textarea'), '图片失败保留草稿')
  assert.equal(await p.locator('.thumb img').count(), 2)
  const sizes = await writes()
  assert.equal(sizes.length, 2)
  assert.ok(sizes.every((n) => n > 0))
  await button(p, '下一步').click()
  await button(p, '确认发送').dblclick()
  await p.locator('.dialog').waitFor({ state: 'detached' })
  assert.deepEqual(await writes(), [
    ...sizes,
    ...sizes,
    {
      text: '图片失败保留草稿',
      pics: [
        { type: 'image/jpeg', pid: 'photo3' },
        { type: 'image/jpeg', pid: 'photo4' },
      ],
    },
  ])
  await app.evaluate(() => globalThis.restoreWrites())
  console.log('Confirmed photo upload, failure recovery and single submission passed')
}
