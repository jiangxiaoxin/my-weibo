const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('desktop', {
  onMaximized: (fn) => {
    ipcRenderer.on('maximized', (_event, value) => fn(value))
  },
  request: (method, data) => ipcRenderer.invoke('weibo', method, data),
  window: (action) => ipcRenderer.send('window', action),
})
