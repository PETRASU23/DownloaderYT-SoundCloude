const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

let server;

ipcMain.handle("choose-save-folder", async () => {
  const result = await dialog.showOpenDialog({ title: "Pilih folder untuk menyimpan hasil OGG", properties: ["openDirectory", "createDirectory"] });
  return result.canceled ? null : result.filePaths[0];
});
ipcMain.handle("open-save-folder", async (_event, folder) => {
  if (typeof folder !== "string" || !path.isAbsolute(folder)) return "Folder hasil tidak valid.";
  return shell.openPath(folder);
});

async function createWindow() {
  try {
    process.env.DOWNLOAD_DIR = path.join(app.getPath("userData"), "downloads");
    server = await import(pathToFileURL(path.join(__dirname, "..", "dist", "server.js")).href);
    await server.startServer(3000);
    const window = new BrowserWindow({
      width: 1080,
      height: 820,
      minWidth: 760,
      minHeight: 620,
      title: "OGG Fetcher",
      webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, "preload.cjs") },
    });
    await window.loadURL("http://127.0.0.1:3000");
  } catch (error) {
    dialog.showErrorBox("OGG Fetcher gagal dibuka", error instanceof Error ? error.message : String(error));
    app.quit();
  }
}

app.whenReady().then(createWindow);
app.on("window-all-closed", async () => {
  await server?.stopServer?.();
  if (process.platform !== "darwin") app.quit();
});
