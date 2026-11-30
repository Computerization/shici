const { app, BrowserWindow, Menu, protocol, session } = require("electron");
const path = require("node:path");

const scheme = "shici";
const appHost = "wordbook";
const home = `${scheme}://${appHost}/index.html`;
const assets = path.join(app.getAppPath(), "dist", "client");
const icon = path.join(app.isPackaged ? process.resourcesPath : __dirname, "shici.ico");
const contentPolicy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

protocol.registerSchemesAsPrivileged([{
  scheme,
  privileges: { standard: true, secure: true, supportFetchAPI: true, allowServiceWorkers: true },
}]);
app.setAppUserModelId("com.shici.wordbook");

function inApp(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === `${scheme}:` && parsed.hostname === appHost;
  } catch {
    return false;
  }
}

function createWindow() {
  const window = new BrowserWindow({
    title: "拾词",
    icon,
    width: 1240,
    height: 820,
    minWidth: 760,
    minHeight: 520,
    backgroundColor: "#151519",
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#1b1b21", symbolColor: "#e7e0df", height: 58 },
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!inApp(url)) event.preventDefault();
  });
  window.once("ready-to-show", () => window.show());
  void window.loadURL(home);
  return window;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(() => {
    protocol.registerSource(scheme, { routes: [{
      match: { host: appHost },
      source: { type: "directory", root: assets, headers: { "Content-Security-Policy": contentPolicy } },
    }] });
    const canNotify = (url, permission) => inApp(url) && permission === "notifications";
    session.defaultSession.setPermissionCheckHandler((contents, permission, origin) => canNotify(origin, permission));
    session.defaultSession.setPermissionRequestHandler((contents, permission, reply, details) => {
      reply(canNotify(details.requestingUrl ?? contents.getURL(), permission));
    });
    Menu.setApplicationMenu(null);
    createWindow();
  }).catch(error => {
    console.error(error);
    app.exit(1);
  });
  app.on("window-all-closed", () => app.quit());
}
