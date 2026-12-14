const { app, BrowserWindow, dialog } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

let server;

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
      webPreferences: { contextIsolation: true, nodeIntegration: false },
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
