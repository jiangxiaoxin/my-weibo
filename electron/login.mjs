import { BrowserWindow, WebContentsView, ipcMain } from 'electron'
import { join } from 'node:path'
const signin =
  'https://passport.weibo.com/sso/signin?entry=miniblog&source=miniblog&url=' +
  encodeURIComponent('https://weibo.com/')

export function login({ main, weibo, appIcon, restrict, restore, opened, closed, success }) {
  const win = new BrowserWindow({
    parent: main,
    modal: true,
    width: 366,
    height: 470,
    frame: false,
    resizable: false,
    show: false,
    icon: appIcon,
    title: '微博官方扫码登录',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, 'signin.cjs'),
      sandbox: true,
      contextIsolation: true,
    },
  })
  opened(win)
  win.removeMenu()
  restrict(win, () => false)
  const view = new WebContentsView({
    webPreferences: {
      session: weibo,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  const web = view.webContents
  const layout = () =>
    view.setBounds({
      x: 8,
      y: 40,
      // Keep the official desktop layout even when the local shell is compact.
      width: Math.max(940, win.getContentSize()[0] - 16),
      height: win.getContentSize()[1] - 88,
    })
  win.contentView.addChildView(view)
  layout()
  let full = false
  const control = (event, command) => {
    if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) return
    if (command === 'retry') web.reload()
    if (command === 'expand') {
      full = !full
      // Windows pins both size constraints on a fixed-size window.
      win.setResizable(true)
      win.setSize(full ? 980 : 366, full ? 700 : 470)
      win.setResizable(false)
      win.center()
      layout()
      web.reload()
    }
  }
  ipcMain.on('signin-control', control)
  win.loadFile(join(import.meta.dirname, 'signin.html')).then(() => {
    if (!win.isDestroyed()) win.show()
  })
  web.on('dom-ready', () => {
    if (full || !web.getURL().startsWith('https://passport.weibo.com/sso/signin')) return
    web
      .insertCSS(
        `
      body:has([class~="w-82.5"]) { overflow:hidden!important;background:silver!important }
      body:has([class~="w-82.5"]) > * { visibility:hidden }
      [class~="w-82.5"] {display:flex!important;visibility:visible!important;position:fixed!important;inset:0!important;width:350px!important;height:100%!important;background:#fff!important;color:#111!important;font:14px SimSun!important;border:2px inset silver!important;z-index:9999}
      [class~="w-82.5"] * {font-family:SimSun!important;border-radius:0!important}
    `,
      )
      .catch(() => {})
  })
  restrict(view, (url) =>
    /^https:\/\/([a-z0-9-]+\.)*(weibo\.com|weibo\.cn|sina\.com\.cn|sina\.cn)\//i.test(url),
  )
  return new Promise((resolve, reject) => {
    let checking = false,
      attempts = 0
    function fail(msg) {
      reject(Error(msg))
      if (!win.isDestroyed()) win.close()
    }
    async function probe() {
      if (checking || win.isDestroyed()) return
      const url = web.getURL()
      if (!/^https:\/\/(www\.)?weibo\.com\//.test(url)) return
      checking = true
      try {
        const account = await restore()
        if (win.isDestroyed()) return
        if (account) {
          success(account)
          resolve(account)
          win.close()
        } else if (++attempts >= 6) fail('暂时无法识别微博账号，请先重试识别')
      } catch (e) {
        if (++attempts >= 4) fail(e.message)
      } finally {
        checking = false
      }
    }
    const timer = setInterval(probe, 1800)
    web.on('did-finish-load', probe)
    win.once('closed', () => {
      clearInterval(timer)
      if (!web.isDestroyed()) web.close()
      ipcMain.off('signin-control', control)
      closed()
      resolve(null)
    })
    web.loadURL(signin).catch((e) => {
      if (e.code !== 'ERR_ABORTED') fail('登录页打开失败，请检查网络')
    })
  })
}
