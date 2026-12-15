const { ipcRenderer, contextBridge } = require('electron')
contextBridge.exposeInMainWorld('signInView', {
  toggle: () => ipcRenderer.send('signin-control', 'expand'),
  retry: () => ipcRenderer.send('signin-control', 'retry'),
})
