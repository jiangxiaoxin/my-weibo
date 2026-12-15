import { _electron } from 'playwright-core'
import { checkImagePreview } from './image-preview.mjs'
import { checkFontSize } from './font-size.mjs'
import { checkLocalImages, checkImageSubmission } from './compose-images.mjs'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises'
import { resolve, dirname, basename } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import metadata from '../package.json' with { type: 'json' }
const installer = process.argv.includes('--installer')
const packed = installer || process.argv.includes('--packed')
const root = await mkdtemp(tmpdir() + '/weibo98-test-')
await mkdir('test-results', { recursive: true })
let app
try {
  let executablePath = resolve(
    packed ? 'release/win-unpacked/Weibo98.exe' : 'node_modules/electron/dist/electron.exe',
  )
  if (installer) {
    const { getPath7za } = await import('app-builder-lib/out/toolsets/7zip.js')
    const packageFile = resolve('release', 'Weibo98-Setup-' + metadata.version + '.exe')
    const folder = resolve(root, 'expanded')
    execFileSync(await getPath7za(), ['x', packageFile, '-o' + folder, '-y'], { windowsHide: true })
    executablePath = resolve(folder, 'Weibo98.exe')
  }
  const profile = resolve(root, 'profile')
  app = await _electron.launch({
    executablePath,
    args: [...(packed ? [] : ['.']), '--user-data-dir=' + profile],
    timeout: 18000,
  })
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), profile)
  if (packed) assert.equal(await app.evaluate(({ app }) => app.getVersion()), metadata.version)
  const p = await app.firstWindow()
  p.setDefaultTimeout(6000)
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 180))
  })
  const click = (s) => p.locator(s).first().click()
  const text = (t) => p.getByText(t, { exact: true }).first().click()
  const ok = () => click('.buttons button')
  const count = async (n) => assert.equal(await p.locator('article').count(), n)
  await p.locator('.photos img').waitFor()
  await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode())))
  await p.screenshot({ path: 'test-results/main.png' })
  await count(8)
  const checkDialog = async () => {
    const dialog = p.locator('dialog')
    await dialog.waitFor()
    const check = await dialog.evaluate((el) => {
      const button = el.querySelector('.close')
      const { left, top, width, height } = button.getBoundingClientRect()
      const title = el.querySelector('.title').getBoundingClientRect()
      return (
        el.matches(':modal') &&
        document.elementFromPoint(left + width / 2, top + height / 2) === button &&
        getComputedStyle(button).placeItems === 'center' &&
        width >= 24 &&
        Math.abs(top + height / 2 - title.top - title.height / 2) < 1 &&
        title.right - left - width >= 4 &&
        el.scrollWidth <= el.clientWidth &&
        el.getBoundingClientRect().bottom <= innerHeight
      )
    })
    assert.ok(check, '标题栏按钮与对话框布局')
  }
  await app.evaluate(({ clipboard }) => {
    // Keep the desktop clipboard completely isolated from the smoke test.
    clipboard.writeImage = (image) => {
      globalThis.testShare = image
    }
    clipboard.readImage = () => globalThis.testShare
  })
  await text('分享')
  await p.getByText(/分享图片已复制/).waitFor()
  assert.equal(await app.evaluate(() => globalThis.testShare.getSize().width), 1280)
  const title = await app.evaluate(() => {
    const bar = globalThis.testShare.crop({ x: 0, y: 0, width: 1280, height: 90 })
    const pixels = bar.toBitmap()
    // Sample the neutral greys of the exported bevel at twice the drawing resolution.
    const grey = (x, y) => pixels[4 * (y * 1280 + x)]
    const samples = (size) => [0, 2, 4, size - 5, size - 3, size - 1]
    const edges = [550, 577, 604].map((x) => {
      const left = x * 2
      const top = 10 * 2
      const width = 25 * 2
      const height = 24 * 2
      return [
        samples(width).map((dx) => grey(left + dx, top + height / 2)),
        samples(height).map((dy) => grey(left + width / 2, top + dy)),
      ]
    })
    return { edges, preview: bar.toPNG().toString('base64') }
  })
  await writeFile('test-results/share-title.png', Buffer.from(title.preview, 'base64'))
  for (const button of title.edges) {
    for (const edge of button) assert.deepEqual(edge, [255, 223, 192, 192, 128, 0])
  }
  const openEditor = async (action) => {
    await text(action)
    const editor = p.locator('.dialog textarea')
    assert.equal(await editor.evaluate((el) => getComputedStyle(el).resize), 'vertical')
  }
  await openEditor('评论')
  await p.fill('textarea', '测试演示评论')
  await ok()
  await text('确认发送')
  await p.getByText('测试演示评论', { exact: false }).first().waitFor()
  await openEditor('发微博')
  await p.fill('textarea', '不应发送的演示草稿')
  await ok()
  await p.locator('.buttons button:last-child:focus').waitFor()
  await p.keyboard.press('Enter')
  assert.equal(await p.inputValue('textarea'), '不应发送的演示草稿')
  await click('.dialog .close')
  if (await p.locator('.dialog').count()) await ok()
  await click('.more')
  await text('拉黑该用户')
  await p.locator('.buttons button:last-child:focus').waitFor()
  await p.keyboard.press('Enter')
  await count(8)
  await p.locator('.folder').nth(2).click({ button: 'right' })
  await text('删除分组')
  await p.locator('.buttons button:last-child:focus').waitFor()
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.folder').count(), 5)
  await text('关注列表')
  await click('.friend')
  await text('后退')
  await p.locator('.friend').first().waitFor()
  await text('后退')
  await text('消息中心')
  await text('全部标为已读')
  await p.locator('.buttons button:last-child:focus').waitFor()
  await ok()
  assert.equal(await p.locator('.message .unread').count(), 0)
  await ok()
  await text('设置')
  await checkDialog()
  await p.locator('.settings strong').last().filter({ hasNotText: '正在计算' }).waitFor()
  await p.screenshot({ path: 'test-results/settings.png' })
  await p.locator('select').first().selectOption('dark')
  await p.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  await p.screenshot({ path: 'test-results/dark.png' })
  await p.locator('select').first().selectOption('light')
  await text('清理缓存')
  await p.locator('.buttons button:last-child:focus').waitFor()
  await ok()
  await p.getByText(/缓存已清理/).waitFor()
  await click('.dialog .close')
  await text('帮助')
  await text('关于微博 98')
  assert.ok((await p.locator('.dialog').innerText()).includes('版本 ' + metadata.version))
  await checkDialog()
  const projectUrl = 'https://github.com/jiangxiaoxin/my-weibo'
  const about = p.locator('.dialog')
  assert.match(await about.innerText(), /作者\s+helloca/)
  const projectLink = about.getByRole('link', { name: projectUrl })
  assert.equal(await projectLink.getAttribute('href'), projectUrl)
  await about.screenshot({ path: 'test-results/about.png' })
  // Verify the operating system handoff without launching a real browser.
  await app.evaluate(({ shell }) => {
    const original = shell.openExternal
    globalThis.projectLinks = []
    shell.openExternal = async (url) => {
      globalThis.projectLinks.push(url)
      if (globalThis.projectLinks.length === 2) {
        shell.openExternal = original
        throw Error('Browser unavailable')
      }
    }
  })
  const readerUrl = p.url()
  await projectLink.click()
  await about.locator('.buttons button:enabled').waitFor()
  assert.deepEqual(await app.evaluate(() => globalThis.projectLinks), [projectUrl])
  assert.equal(p.url(), readerUrl)
  await projectLink.press('Enter')
  await about.getByText(/无法打开默认浏览器/).waitFor()
  assert.deepEqual(await app.evaluate(() => globalThis.projectLinks), [projectUrl, projectUrl])
  await ok()
  await text('帮助')
  await text('升级与卸载')
  await checkDialog()
  await p.locator('.dialog').screenshot({ path: 'test-results/maintenance.png' })
  await ok()
  await click('.photos button')
  await checkDialog()
  await checkImagePreview(p)
  await click('article .bare')
  await count(2)
  await click('.profile button:last-of-type')
  await click('.buttons button:last-child')
  await text('后退')
  await count(8)
  await text('我的关注')
  await count(8)
  await click('article:nth-child(2)')
  await click('article:nth-child(2) .bare')
  await text('后退')
  assert.match(await p.locator('.detail .name').first().innerText(), /阿远/)
  await p.fill('#search', '山海之间')
  await text('查找')
  await count(2)
  await text('我的收藏')
  await count(9)
  await text('整理收藏')
  await checkDialog()
  await p.locator('.dialog').screenshot({ path: 'test-results/folders.png' })
  await p.fill('.dialog input[type=text]', '测试组')
  await ok()
  await text('测试组')
  await count(1)
  await click('.star')
  await ok()
  await count(0)
  await text('我的关注')
  await click('.star')
  await text('全部收藏')
  await count(9)
  await click('article:nth-child(4) .bare')
  await click('.profile button:last-of-type')
  assert.equal(await p.locator('.profile button:last-of-type').innerText(), '取消关注')
  await click('.profile button:last-of-type')
  await ok()
  await text('后退')
  const author = await p.locator('article b').first().innerText()
  const kept = (await p.locator('article b').allInnerTexts()).filter((name) => name !== author)
  await click('.more')
  await text('拉黑该用户')
  await ok()
  assert.deepEqual(await p.locator('article b').allInnerTexts(), kept)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(960, 620))
  await p.waitForFunction(() => innerWidth <= 960)
  await p.screenshot({ path: 'test-results/small.png' })
  const divider = p.locator('.split').first()
  const start = await divider.boundingBox()
  await p.mouse.move(start.x + 2, start.y + 8)
  await p.mouse.down()
  await p.mouse.move(start.x + 48, start.y + 8)
  await p.mouse.up()
  assert.ok((await divider.boundingBox()).x > start.x + 20)
  await text('设置')
  await checkDialog()
  await text('重置栏宽')
  assert.ok(await p.getByRole('button', { name: '重置栏宽' }).isDisabled())
  assert.equal((await divider.boundingBox()).x, start.x)
  await click('.dialog .close')
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  assert.deepEqual(errors, [])
  await openEditor('转发')
  await p.fill('textarea', '演示转发')
  await ok()
  await text('确认发送')
  await text('发微博')
  await p.fill('textarea', '演示发布')
  await ok()
  await text('确认发送')
  await text('我的关注')
  assert.ok((await p.locator('article').allInnerTexts()).some((t) => t.includes('演示发布')))
  assert.ok((await p.locator('article').allInnerTexts()).some((t) => t.includes('演示转发')))
  await checkLocalImages(app, p, checkDialog)
  await click('.controls .close')
  assert.equal(
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()),
    false,
  )
  await app.evaluate(({ app }) => app.emit('second-instance'))
  assert.equal(
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()),
    true,
  )
  await checkFontSize(p, checkDialog)
  console.log('Desktop interactions passed')
  if (process.argv.includes('--login')) {
    await text('扫码登录')
    let login
    for (let attempt = 0; attempt < 75; attempt++) {
      login = app.windows().find((w) => w.url().endsWith('/electron/signin.html'))
      if (login) break
      await p.waitForTimeout(200)
    }
    if (!login) {
      console.log(
        'Login window types',
        app.windows().map((w) => new URL(w.url()).protocol),
      )
      console.log(
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows().map((w) => [
            w.isVisible(),
            w.webContents.getTitle().slice(0, 24),
            w.getSize(),
          ]),
        ),
      )
      throw Error('未找到本地扫码窗口')
    }
    await login.locator('#expand').waitFor({ timeout: 6000 })
    for (let i = 0; i < 50; i++) {
      const ready = await app.evaluate(async ({ webContents }) => {
        const official = webContents
          .getAllWebContents()
          .find((w) => w.getURL().startsWith('https://passport.weibo.com/'))
        if (!official) return false
        return official.executeJavaScript(
          `[...document.querySelectorAll('img,canvas')].some(i=>{const r=i.getBoundingClientRect();return r.width>115&&r.height>115&&r.left>=0&&r.right<=350&&r.top>0&&r.bottom<=innerHeight&&getComputedStyle(i).visibility==='visible'&&(i.naturalWidth>100||i.tagName==='CANVAS')})`,
        )
      })
      if (ready) break
      if (i === 49) throw Error('官方二维码未完整显示')
      await p.waitForTimeout(500)
    }
    console.log('Official code visible in classic login window')
    await login.locator('#expand').click()
    await login.waitForFunction(() => innerWidth >= 900)
    await login.locator('#expand').click()
    await login.waitForFunction(() => innerWidth < 400)
    await login.locator('#close').click()
    await p.getByText(/已取消登录/).waitFor()
  }
  // Isolated process only. No network requests or real accounts are used in this section.
  await app.evaluate(({ session }) => {
    const wb = session.fromPartition('persist:weibo-account')
    const fixture = {
      idstr: '876',
      user: { id: 22, screen_name: '测试作者', following: true },
      text_raw: '测试收藏正文',
      favorited: true,
    }
    wb.fetch = async (url, options) => {
      const path = new URL(url).pathname
      if (options.method === 'POST') {
        globalThis.fixtureWrites = (globalThis.fixtureWrites || 0) + 1
        return Response.json({ ok: 0, msg: '模拟写入失败' })
      }
      const data = {
        '/ajax/message/cmt': {
          ok: 1,
          data: {
            comments: [{ id: 303, user: fixture.user, text_raw: '测试互动', status: fixture }],
          },
        },
        '/ajax/message/attitudes': { ok: 1, data: { attitudes: [] } },
        '/ajax/statuses/mentions': { ok: 1, data: { statuses: [] } },
        '/ajax/comments/mentions': { ok: 1, data: { comments: [] } },
        '/ajax/config/get_config': { ok: 1, data: { ab_test: {} } },
        '/ajax/feed/allGroups': {
          ok: 1,
          groups: [
            {
              group_type: 0,
              group: [
                { gid: '10001888', uid: 888 },
                { gid: '11000888', uid: 888 },
              ],
            },
          ],
        },
        '/ajax/profile/info': { data: { user: { id: 888, screen_name: '测试账号' } } },
        '/ajax/feed/friendstimeline': { statuses: [fixture] },
        '/ajax/statuses/buildComments': { data: [] },
        '/ajax/favorites/all_fav': { data: [fixture] },
      }
      return Response.json(data[path] || { ok: 0 })
    }
    wb.cookies.get = async () => [{ value: 'fixture' }]
    // Reproduce the successful sign-in redirect inside the disposable test partition.
    wb.protocol.handle('https', (request) => {
      if (new URL(request.url).hostname === 'passport.weibo.com') {
        return new Response('<script>location.replace("https://weibo.com/")</script>', {
          headers: { 'Content-Type': 'text/html' },
        })
      }
      return new Response('Welcome', { headers: { 'Content-Type': 'text/html' } })
    })
  })
  await text('扫码登录')
  await p.getByText('测试账号', { exact: true }).waitFor()
  await count(1)
  await p.getByText('消息中心 (1)').waitFor()
  for (const action of ['取消关注', '取消收藏', '拉黑该用户']) {
    if (action === '拉黑该用户') await click('.more')
    await text(action)
    await p.locator('.buttons button:last-child:focus').waitFor()
    await p.keyboard.press('Enter')
    await p.locator('.dialog').waitFor({ state: 'detached' })
  }
  assert.equal(await app.evaluate(() => globalThis.fixtureWrites || 0), 0)
  await text('消息中心 (1)')
  await click('.message')
  await p.getByText('消息中心', { exact: true }).waitFor()
  await text('后退')
  await p.locator('.message').waitFor()
  await ok()
  await text('评论')
  await p.fill('textarea', '失败保留内容')
  await ok()
  await text('确认发送')
  await p.getByText('模拟写入失败', { exact: true }).waitFor()
  assert.equal(await p.inputValue('textarea'), '失败保留内容')
  assert.equal(await app.evaluate(() => globalThis.fixtureWrites), 1)
  await click('.dialog .close')
  await ok()
  await checkImageSubmission(app, p)
  console.log('Sign-in redirect with ab_test-only config passed')
  await text('我的收藏')
  await text('整理收藏')
  await p.fill('.dialog input[type=text]', '本机分组')
  await ok()
  await p.getByText('本机分组', { exact: true }).waitFor()
  await p.reload()
  await text('本机分组')
  await count(1)
  await click('.star')
  await ok()
  await p.getByText('模拟写入失败', { exact: true }).waitFor()
  await click('.buttons button:last-child')
  await count(1)
  await text('设置')
  await checkDialog()
  await p.locator('.settings strong').last().filter({ hasNotText: '正在计算' }).waitFor()
  await p.locator('.dialog').screenshot({ path: 'test-results/account.png' })
  await text('清理缓存')
  await p.locator('.buttons button:last-child:focus').waitFor()
  await ok()
  await p.getByText(/缓存已清理/).waitFor()
  assert.ok(await p.locator('.settings').getByText('测试账号').isVisible())
  await text('退出登录')
  await checkDialog()
  await p.locator('.dialog').screenshot({ path: 'test-results/logout.png' })
  await ok()
  await p.locator('.login').waitFor()
  await app.evaluate(({ session }) => {
    const wb = session.fromPartition('persist:weibo-account')
    const original = wb.fetch
    wb.fetch = async (...args) => {
      wb.fetch = original
      return Response.json({ ok: 0, msg: '模拟账号查询失败' })
    }
  })
  await p.reload()
  await text('重试识别')
  await p.getByText('测试账号', { exact: true }).waitFor()
  console.log('Retry without a new scan passed')
  assert.deepEqual(errors, [])
  console.log('Fixture account, persisted folder, remote rejection and sign out passed')
  await text('设置')
  await p.getByLabel('关闭窗口').selectOption({ label: '退出应用' })
  await ok()
  const closed = p.waitForEvent('close')
  await click('.controls .close').catch((e) => {
    if (!p.isClosed()) throw e
  })
  await closed
  console.log('Direct close preference passed')
} finally {
  if (app && app.process().exitCode === null)
    await app.close().catch((e) => {
      if (app.process().exitCode === null) throw e
    })
  const testedPath = await realpath(root)
  if (
    dirname(testedPath) === (await realpath(tmpdir())) &&
    /^weibo98-test-[a-zA-Z0-9]+$/.test(basename(testedPath))
  ) {
    await rm(testedPath, { recursive: true, force: true, maxRetries: 5 })
  }
}
