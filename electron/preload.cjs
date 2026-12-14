const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("oggFetcher", {
  chooseSaveFolder: () => ipcRenderer.invoke("choose-save-folder"),
  openSaveFolder: (folder) => ipcRenderer.invoke("open-save-folder", folder),
});
