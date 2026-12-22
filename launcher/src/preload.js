const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('neo', {
  call: (name, ...args) => ipcRenderer.invoke('neo', name, ...args),
  on: fn => ipcRenderer.on('neo', (_, event, data) => fn(event, data)),
});
