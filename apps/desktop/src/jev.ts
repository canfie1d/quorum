import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** Hooks call this. A Jev already on the port is left alone. */
export const JEV_PORT = 8000;
export const JEV_HEALTH_URL = `http://127.0.0.1:${JEV_PORT}/healthz`;
const MODEL_DIR = ["models", "gliformer-large-v1"] as const;

const JEFF_BOOT = [
  "import os, site",
  'site.addsitedir(os.environ["JEFF_SITE"])',
  "from jeff.server.main import main",
  "main()",
].join("\n");

const STRIP_ENV = [
  "ELECTRON_RUN_AS_NODE",
  "ELECTRON_NO_ASAR",
  "DYLD_LIBRARY_PATH",
  "DYLD_FRAMEWORK_PATH",
  "DYLD_INSERT_LIBRARIES",
  "NODE_OPTIONS",
  "PYTHONHOME",
  "PYTHONPATH",
] as const;

export type JeffLaunch = {
  command: string;
  args: string[];
  cwd: string;
  sitePackages: string;
  model: string;
};

export type JevStart = { action: "reuse" } | { action: "skip" } | { action: "spawn"; launch: JeffLaunch };

export type StartedJev = {
  stop: () => void;
  status: "reused" | "started" | "missing";
};

export function bundledJeffRoot(opts: { isPackaged: boolean; resourcesPath: string; moduleDir: string }): string {
  if (opts.isPackaged) return path.join(opts.resourcesPath, "jeff");
  return path.resolve(opts.moduleDir, "../vendor/jeff");
}

function insideRoot(root: string, candidate: string): boolean {
  const base = path.resolve(root);
  const resolved = path.resolve(candidate);
  return resolved === base || resolved.startsWith(base + path.sep);
}

export function resolveJeffLaunch(root: string): JeffLaunch | null {
  const pointer = path.join(root, "python-bin.txt");
  if (!fs.existsSync(pointer)) return null;
  const rel = fs.readFileSync(pointer, "utf8").trim();
  if (!rel || path.isAbsolute(rel)) return null;
  const command = path.resolve(root, rel);
  const sitePackages = path.join(root, "site-packages");
  const model = path.join(root, ...MODEL_DIR);
  if (!insideRoot(root, command) || !fs.existsSync(command)) return null;
  if (!fs.existsSync(path.join(sitePackages, "jeff", "server", "main.py"))) return null;
  if (!fs.existsSync(model) || fs.readdirSync(model).length === 0) return null;
  return {
    command,
    args: ["-c", JEFF_BOOT],
    cwd: root,
    sitePackages,
    model,
  };
}

export function decideJevStart(healthy: boolean, launch: JeffLaunch | null): JevStart {
  if (healthy) return { action: "reuse" };
  if (!launch) return { action: "skip" };
  return { action: "spawn", launch };
}

/** Electron's library path makes torch load the wrong binaries. Drop it. */
export function jevProcessEnv(base: NodeJS.ProcessEnv, launch: Pick<JeffLaunch, "sitePackages" | "model">): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base };
  for (const key of STRIP_ENV) delete env[key];
  env.PYTHONNOUSERSITE = "1";
  env.PYTHONUNBUFFERED = "1";
  env.PYTHONDONTWRITEBYTECODE = "1";
  env.HF_HUB_OFFLINE = "1";
  env.TRANSFORMERS_OFFLINE = "1";
  env.JEFF_SITE = launch.sitePackages;
  env.JEFF_MODEL = launch.model;
  env.JEFF_HOST = "127.0.0.1";
  env.JEFF_PORT = String(JEV_PORT);
  env.JEFF_WARMUP = "0";
  return env;
}

export async function jevIsUp(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchImpl(JEV_HEALTH_URL, { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function startBundledJev(opts: {
  root: string;
  logFile?: string;
  fetchImpl?: typeof fetch;
}): Promise<StartedJev> {
  const decision = decideJevStart(await jevIsUp(opts.fetchImpl), resolveJeffLaunch(opts.root));
  if (decision.action === "reuse") return { status: "reused", stop() {} };
  if (decision.action === "skip") return { status: "missing", stop() {} };

  const launch = decision.launch;
  let log: fs.WriteStream | undefined;
  if (opts.logFile) {
    fs.mkdirSync(path.dirname(opts.logFile), { recursive: true });
    log = fs.createWriteStream(opts.logFile, { flags: "a" });
    log.write(`[${new Date().toISOString()}] starting ${launch.command}\n`);
  }
  const child: ChildProcess = spawn(launch.command, launch.args, {
    cwd: launch.cwd,
    env: jevProcessEnv(process.env, launch),
    stdio: log ? ["ignore", "pipe", "pipe"] : "ignore",
    windowsHide: true,
  });
  if (log && child.stdout && child.stderr) {
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
  }
  child.on("error", (err) => {
    log?.write(`spawn failed: ${err.message}\n`);
  });
  child.on("exit", (code) => {
    log?.write(`jeff exited ${code ?? "null"}\n`);
  });

  // ponytail: force-quit skips SIGTERM, so this process can keep port 8000.
  // The next launch sees /healthz and leaves it up. A pid file would reap it
  // and could also kill a recycled pid.
  return {
    status: "started",
    stop() {
      if (child.exitCode !== null || child.killed) return;
      child.kill("SIGTERM");
    },
  };
}
