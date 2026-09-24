import { app, BrowserWindow, dialog, shell } from "electron";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PickDirectoryResult } from "../../cli/src/pick-directory.ts";
import { readJevSettings, type JevMode } from "../../cli/src/jev-settings.ts";
import { startServer } from "../../cli/src/server.ts";
import { bundledJeffRoot, startBundledJev, type StartedJev } from "./jev.ts";

const APP_NAME = "Quorum";

// ponytail: Finder launches don't inherit the shell PATH. These prefixes cover
// Homebrew, /usr/local, and the Claude installer. A login shell would be the upgrade.
function exposeUserBins(): void {
  const home = os.homedir();
  const extra = ["/opt/homebrew/bin", "/usr/local/bin", path.join(home, ".local/bin")];
  const current = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const merged = [...extra.filter((dir) => !current.includes(dir)), ...current];
  process.env.PATH = merged.join(path.delimiter);
}

function canvasDir(): string {
  if (app.isPackaged) return path.join(process.resourcesPath, "web");
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, "../../web/dist");
}

async function chooseProjectFolder(defaultPath?: string): Promise<PickDirectoryResult> {
  const result = await dialog.showOpenDialog({
    title: "Select a project folder",
    properties: ["openDirectory"],
    ...(defaultPath ? { defaultPath } : {}),
  });
  const picked = result.filePaths[0];
  if (result.canceled || !picked) return { cancelled: true };
  return { cancelled: false, path: picked };
}

let closeServer: (() => void) | undefined;
let stopJev: (() => void) | undefined;
let windowRef: BrowserWindow | undefined;

function jeffRoot(): string {
  return bundledJeffRoot({
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    moduleDir: path.dirname(fileURLToPath(import.meta.url)),
  });
}

let localJev: Promise<StartedJev> | undefined;

function startLocalJev(): Promise<StartedJev> {
  localJev ??= startBundledJev({
    root: jeffRoot(),
    logFile: path.join(app.getPath("logs"), "jeff.log"),
  }).then((jev) => {
    stopJev = jev.stop;
    return jev;
  });
  return localJev;
}

/** Hosted Jev does not need the bundled jeff, so it frees its memory. */
async function applyJevMode(mode: JevMode): Promise<void> {
  if (mode === "local") {
    await startLocalJev();
    return;
  }
  const running = localJev;
  localJev = undefined;
  stopJev = undefined;
  // ponytail: SIGTERM does not wait for exit. Switching straight back to local
  // can see the old process on /healthz, reuse it, and lose it a moment later.
  if (running) (await running).stop();
}

async function openQuorum(): Promise<void> {
  const staticRoot = canvasDir();
  if (!fs.existsSync(path.join(staticRoot, "index.html"))) {
    throw new Error("Quorum is missing its interface files.");
  }
  const jevPromise = readJevSettings().mode === "local" ? startLocalJev() : Promise.resolve(null);
  const started = await startServer({
    root: "",
    port: 0,
    staticRoot,
    pickDirectory: chooseProjectFolder,
    onJevModeChange: applyJevMode,
  });
  closeServer = started.close;
  const jev = await jevPromise;
  const url = `http://127.0.0.1:${started.port}`;
  if (!app.isPackaged) {
    console.log(`Quorum ${url}`);
    if (!jev) console.log("Jev: hosted (TypeSafe). Bundled jeff not started.");
    if (jev?.status === "started") console.log("Jev http://127.0.0.1:8000");
    if (jev?.status === "missing") console.log("Bundled Jev is not in this build.");
  }

  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: APP_NAME,
    backgroundColor: "#0c100e",
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  windowRef = win;
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    void shell.openExternal(target);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, target) => {
    let next: URL;
    try {
      next = new URL(target);
    } catch {
      event.preventDefault();
      return;
    }
    if (next.origin !== new URL(url).origin) event.preventDefault();
  });
  await win.loadURL(url);
}

exposeUserBins();
app.setName(APP_NAME);
if (process.platform === "win32") app.setAppUserModelId("app.quorum.desktop");

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const win = windowRef;
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.on("before-quit", () => {
    stopJev?.();
    closeServer?.();
  });
  app.on("window-all-closed", () => {
    app.quit();
  });
  app
    .whenReady()
    .then(openQuorum)
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      dialog.showErrorBox(APP_NAME, message);
      app.quit();
    });
}
