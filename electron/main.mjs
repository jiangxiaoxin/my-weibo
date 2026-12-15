import { login } from './login.mjs'
import { iconBitmap } from '../scripts/icon.mjs'
import {
  app,
  nativeTheme,
  nativeImage,
  Tray,
  Menu,
  dialog,
  BrowserWindow,
  ipcMain,
  session,
  shell,
  clipboard,
} from 'electron'
import { join } from 'node:path'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { client } from './weibo.mjs'
import { uploadEndpoint } from './image-upload.mjs'
import metadata from '../package.json' with { type: 'json' }

const origin = 'https://weibo.com/'
const dev = !app.isPackaged && process.argv.includes('--weibo-dev')
let main, auth, weibo, api, me, tray, appIcon
let quitting = false,
  toTray = true,
  dirty = false
function showMain() {
  if (main.isMinimized()) main.restore()
  main.show()
  ;(auth || main).focus()
}
function closeToTray(e) {
  if (!quitting && toTray && tray) {
    e.preventDefault()
    main.hide()
  } else if (dirty) {
    const answer = dialog.showMessageBoxSync(main, {
      type: 'warning',
      title: '未发送的内容',
      message: '退出会丢弃尚未发送的内容，确定退出吗？',
      buttons: ['取消', '丢弃并退出'],
      defaultId: 0,
      cancelId: 0,
    })
    if (answer !== 1) {
      e.preventDefault()
      quitting = false
      showMain()
    }
  }
}
function setupTray() {
  try {
    tray = new Tray(appIcon)
    tray.setToolTip('微博 98')
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '打开微博 98', click: showMain },
        { type: 'separator' },
        { label: '退出应用', click: () => app.quit() },
      ]),
    )
    tray.on('click', showMain)
  } catch {
    tray = null
  }
  main.on('close', closeToTray)
  app.on('before-quit', () => {
    quitting = true
  })
  app.on('will-quit', () => tray?.destroy())
}
const trusted = (e) => e.sender === main.webContents && e.senderFrame === main.webContents.mainFrame
function restrict(win, allow) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const guard = (e, url) => {
    if (!allow(url)) e.preventDefault()
  }
  win.webContents.on('will-navigate', guard)
  win.webContents.on('will-redirect', guard)
}
function restrictPermissions(s) {
  const allowed = (contents, permission) =>
    permission === 'fullscreen' && contents === main?.webContents
  s.setPermissionRequestHandler((contents, permission, cb) => cb(allowed(contents, permission)))
  s.setPermissionCheckHandler(allowed)
}
async function restore() {
  if (!(await weibo.cookies.get({ url: origin, name: 'SUB' })).length) return null
  return api.account()
}
async function clearWebCache() {
  await Promise.all(
    [session.defaultSession, weibo].flatMap((s) => [
      s.clearCache(),
      s.clearCodeCaches({ urls: [] }),
    ]),
  )
}
async function clearPreviousVersionCache() {
  const marker = join(app.getPath('userData'), 'cache-version')
  const version = app.getVersion()
  const previous = await readFile(marker, 'utf8').catch((err) => {
    if (err.code !== 'ENOENT') throw err
    return ''
  })
  if (previous === version) return
  await clearWebCache()
  await writeFile(marker, version, 'utf8')
}
async function request(method, data = {}) {
  if (method === 'appIcon') return appIcon.toDataURL()
  if (method === 'preferences') {
    toTray = data.tray !== false
    nativeTheme.themeSource = ['dark', 'light'].includes(data.theme) ? data.theme : 'system'
    return true
  }
  if (method === 'sharePhoto') {
    const u = new URL(data.url)
    if (
      u.protocol !== 'https:' ||
      !/[.](sinaimg[.]cn|weibocdn[.]com)$/.test(u.hostname) ||
      u.port ||
      u.username ||
      u.password
    )
      throw Error('配图地址无效')
    const res = await session.defaultSession.fetch(u.href, {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok || !res.headers.get('content-type')?.startsWith('image/'))
      throw Error('配图加载失败，请重试')
    return nativeImage
      .createFromBuffer(Buffer.from(await res.arrayBuffer()))
      .resize({ width: 1000 })
      .toDataURL()
  }
  if (method === 'copyImage') {
    if (!data.image?.startsWith('data:image/png;base64,') || data.image.length > 52000000)
      throw Error('截图尺寸过大')
    const picture = nativeImage.createFromDataURL(data.image)
    if (picture.isEmpty()) throw Error('无法生成分享图片')
    clipboard.writeImage(picture)
    const copied = clipboard.readImage()
    if (
      copied.isEmpty() ||
      copied.getSize().width !== picture.getSize().width ||
      copied.getSize().height !== picture.getSize().height
    )
      throw Error('剪贴板不可用，请重试')
    return true
  }
  if (method === 'video') {
    if (!/^https:\/\/weibo\.com\/\d+\/[A-Za-z0-9]+$/.test(data.url)) throw Error('视频地址无效')
    const player = new BrowserWindow({
      parent: main,
      width: 920,
      height: 700,
      autoHideMenuBar: true,
      icon: appIcon,
      webPreferences: {
        session: weibo,
        sandbox: true,
        nodeIntegration: false,
        contextIsolation: true,
      },
    })
    restrict(player, (url) => /^https:\/\/(?:www\.)?weibo\.com\//.test(url))
    try {
      await player.loadURL(data.url)
    } catch {
      if (!player.isDestroyed()) player.close()
      throw Error('视频页面无法打开，请稍后重试')
    }
    return true
  }
  if (method === 'cacheSize' || method === 'clearCache') {
    const sessions = [session.defaultSession, weibo]
    if (method === 'clearCache') await clearWebCache()
    const sizes = await Promise.all(sessions.map((s) => s.getCacheSize()))
    return sizes.reduce((sum, size) => sum + size, 0)
  }
  if (method === 'restore') return (me = await restore())
  if (method === 'login') {
    if (auth) throw Error('登录窗口已经打开')
    return login({
      main,
      weibo,
      appIcon,
      restrict,
      restore,
      opened: (win) => {
        auth = win
      },
      closed: () => {
        auth = null
      },
      success: (user) => {
        me = user
      },
    })
  }
  if (method === 'logout') {
    me = null
    await weibo.clearStorageData()
    await weibo.clearCache()
    await weibo.cookies.flushStore()
    return true
  }
  if (method === 'openProject') {
    try {
      await shell.openExternal(metadata.homepage)
    } catch {
      throw Error('无法打开默认浏览器，请复制项目链接到浏览器中打开。')
    }
    return true
  }
  if (method === 'copy' || method === 'open') {
    if (!/^https:\/\/weibo\.com\/\d+\/[A-Za-z0-9]+$/.test(data.url)) throw Error('链接无效')
    if (method === 'copy') clipboard.writeText(data.url)
    else await shell.openExternal(data.url)
    return true
  }
  if (!me || data.account !== me.id) throw Error('请先登录微博')
  const path = join(app.getPath('userData'), 'folders-' + me.id + '.json')
  switch (method) {
    case 'friends':
      return api.friends(data)
    case 'messages':
      return api.messages()
    case 'publish':
      return api.publish(data, me)
    case 'folders':
      try {
        return JSON.parse(await readFile(path, 'utf8'))
      } catch (e) {
        if (e.code === 'ENOENT') return []
        throw Error('分组文件无法读取，已停止加载')
      }
    case 'save':
      if (!Array.isArray(data.groups)) throw Error('分组格式错误')
      await writeFile(path + '.tmp', JSON.stringify(data.groups), 'utf8')
      await rename(path + '.tmp', path)
      return true
    case 'list':
      return api.list(me.id, data)
    case 'profile':
      return api.profile(data.uid)
    case 'comments':
      return api.comments(data)
    case 'longText':
      return api.longText(data.mid)
    case 'change':
      return api.change(data)
    default:
      throw Error('未知请求')
  }
}
ipcMain.handle('weibo', async (e, method, data) => {
  if (!trusted(e)) return { error: '非法调用' }
  try {
    return { value: await request(method, data) }
  } catch (err) {
    return { error: err.message }
  }
})
ipcMain.on('window', (e, action) => {
  if (!trusted(e)) return
  if (action === 'dirty' || action === 'clean') dirty = action === 'dirty'
  if (action === 'quit') app.quit()
  if (action === 'close') main.close()
  if (action === 'minimize') main.minimize()
  if (action === 'maximize') main.isMaximized() ? main.unmaximize() : main.maximize()
})
// Bound each partition's network cache. Session cookies and local folders are separate.
app.commandLine.appendSwitch('disk-cache-size', String(64 * 1024 * 1024))
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!main || main.isDestroyed()) return
    showMain()
  })
  app
    .whenReady()
    .then(async () => {
      weibo = session.fromPartition('persist:weibo-account')
      restrictPermissions(weibo)
      restrictPermissions(session.defaultSession)
      if (app.isPackaged)
        await clearPreviousVersionCache().catch(() => {
          console.warn('旧版网页缓存尚未清理，下次启动将重试。')
        })
      // Secondary video windows are viewers only. Account writes go through the confirmed app flow.
      const writeTargets = { urls: ['https://weibo.com/ajax/*', uploadEndpoint + '*'] }
      weibo.webRequest.onBeforeRequest(writeTargets, (details, done) => {
        const viewer = details.webContentsId
        const isViewer =
          viewer &&
          BrowserWindow.getAllWindows().some(
            (win) => win !== main && win !== auth && win.webContents.id === details.webContentsId,
          )
        done({ cancel: !!isViewer && !['GET', 'HEAD', 'OPTIONS'].includes(details.method) })
      })
      weibo.webRequest.onBeforeSendHeaders(writeTargets, (d, cb) => {
        d.requestHeaders.Referer = origin
        if (d.method === 'POST') d.requestHeaders.Origin = 'https://weibo.com'
        cb({ requestHeaders: d.requestHeaders })
      })
      session.defaultSession.webRequest.onBeforeSendHeaders(
        { urls: ['https://*.sinaimg.cn/*', 'https://*.weibocdn.com/*'] },
        (d, cb) => {
          d.requestHeaders.Referer = origin
          cb({ requestHeaders: d.requestHeaders })
        },
      )
      api = client(weibo)
      appIcon = nativeImage.createFromBitmap(iconBitmap(32), { width: 32, height: 32 })
      main = new BrowserWindow({
        icon: appIcon,
        title: '微博 98',
        width: 1280,
        height: 850,
        minWidth: 960,
        minHeight: 620,
        frame: false,
        backgroundColor: '#c0c0c0',
        webPreferences: {
          backgroundThrottling: false,
          preload: join(import.meta.dirname, 'preload.cjs'),
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
        },
      })
      main.on('closed', () => {
        if (!quitting) app.quit()
      })
      main.removeMenu()
      setupTray()
      const notifySize = () => main.webContents.send('maximized', main.isMaximized())
      main.on('maximize', notifySize)
      main.on('unmaximize', notifySize)
      restrict(main, () => false)
      app.on('window-all-closed', () => app.quit())
      if (dev) await main.loadURL('http://127.0.0.1:5189/')
      else await main.loadFile(join(import.meta.dirname, '../dist/index.html'))
    })
    .catch((e) => {
      console.error(e)
      app.quit()
    })
}
