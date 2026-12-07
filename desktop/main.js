/*
 * Scan Alimentar — aplicația pentru calculator (Electron).
 *
 * Cum primește actualizări:
 *  1. Datele și interfața: la pornire încarcă site-ul de pe GitHub Pages (config.json → siteUrl).
 *     Orice actualizare publicată pe GitHub ajunge automat, fără reinstalare.
 *     Fără internet, folosește copia salvată de site sau copia inclusă în aplicație.
 *  2. Aplicația însăși: verifică la pornire versiunile noi publicate în GitHub Releases
 *     și le instalează la următoarea închidere (electron-updater).
 */
"use strict";
const { app, BrowserWindow, protocol, net, shell, session, Menu, dialog } = require("electron");
const path = require("path");
const { pathToFileURL } = require("url");
const fs = require("fs");

const WEB = path.join(__dirname, "web");
let cfg = { siteUrl: "" };
try { cfg = Object.assign(cfg, JSON.parse(fs.readFileSync(path.join(__dirname, "config.json"), "utf8"))); } catch {}
const SITE = /^https:\/\//.test(cfg.siteUrl || "") ? cfg.siteUrl.replace(/\/?$/, "/") : "";
const LOCAL = "app://local/index.html";

// schema app:// servește copia locală a aplicației, cu fetch() și securitate ca pe un site real
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 860, minWidth: 380, minHeight: 560, backgroundColor: "#f3f6f9",
    title: "Scan Alimentar", icon: path.join(__dirname, "build", "icon.png"), show: false,
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false }
  });
  win.once("ready-to-show", () => win.show());

  const allowed = url => url.startsWith("app://local/") || (SITE && url.startsWith(SITE));
  // linkurile externe (surse, GitHub) se deschid în browserul obișnuit, nu în aplicație
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!allowed(url)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });

  // fără site sau fără internet și fără copie salvată: copia locală
  let fellBack = false;
  win.webContents.on("did-fail-load", (_e, code, _desc, url, isMain) => {
    if (isMain && !fellBack && SITE && url.startsWith(SITE)) { fellBack = true; win.loadURL(LOCAL); }
  });
  win.loadURL(SITE ? SITE + "index.html" : LOCAL);
}

app.whenReady().then(() => {
  protocol.handle("app", req => {
    const u = new URL(req.url);
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, "") || "index.html";
    const file = path.normalize(path.join(WEB, rel));
    if (!file.startsWith(WEB + path.sep)) return new Response("Forbidden", { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // aplicația nu are nevoie de cameră directă, locație sau notificări: fotografia se alege prin dialogul sistemului
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb, details) => cb(perm === "clipboard-sanitized-write" || (perm === "media" && (details.mediaTypes || []).every(t => t === "video"))));
  if (process.platform !== "darwin") Menu.setApplicationMenu(null);
  createWindow();

  if (app.isPackaged) {
    try {
      const { autoUpdater } = require("electron-updater");
      autoUpdater.autoDownload = true;
      autoUpdater.on("update-downloaded", info => {
        dialog.showMessageBox(win, { type: "info", buttons: ["Repornește acum", "Mai târziu"], defaultId: 0, cancelId: 1,
          title: "Scan Alimentar", message: `Versiunea ${info.version} a fost descărcată.`, detail: "Se instalează la repornirea aplicației." })
          .then(r => { if (r.response === 0) autoUpdater.quitAndInstall(); });
      });
      autoUpdater.checkForUpdates().catch(() => {});
    } catch { /* fără actualizări automate dacă modulul lipsește */ }
  }
});
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
