/**
 * Build the jeff sidecar that the desktop app spawns.
 * Pins logan-markewich/jeff, a CPython from uv, and knowledgator/gliformer-large-v1.
 * Output is apps/desktop/vendor/jeff (gitignored, copied into the installer).
 *
 * ponytail: the bundle is built for this machine's OS and CPU. A universal
 * binary would mean a second python-build-standalone + torch wheel per arch.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const JEFF_REV = "34b32f99a727c47b679adde33f4702a001e02979";
const UV_VERSION = "0.12.18";
const MODEL_ID = "knowledgator/gliformer-large-v1";

const desktopRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vendorRoot = path.join(desktopRoot, "vendor");
const jeffRoot = path.join(vendorRoot, "jeff");
const workRoot = path.join(vendorRoot, ".work");
const uvBin = path.join(vendorRoot, "uv", process.platform === "win32" ? "uv.exe" : "uv");
const force = process.argv.includes("--force");

function run(cmd, args, opts = {}) {
  const env = { ...process.env, ...opts.env };
  delete env.VIRTUAL_ENV;
  delete env.CONDA_PREFIX;
  env.GIT_TERMINAL_PROMPT = "0";
  execFileSync(cmd, args, { stdio: "inherit", ...opts, env });
}

function readText(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim() : "";
}

function modelDir() {
  return path.join(jeffRoot, "models", "gliformer-large-v1");
}

function modelReady() {
  const dir = modelDir();
  return fs.existsSync(dir) && fs.readdirSync(dir).length > 0;
}

function runtimeReady() {
  const site = path.join(jeffRoot, "site-packages");
  return (
    fs.existsSync(path.join(site, "jeff", "server", "main.py")) &&
    fs.existsSync(path.join(site, "huggingface_hub", "__init__.py")) &&
    fs.existsSync(path.join(site, "torch", "__init__.py"))
  );
}

function bundleReady() {
  if (readText(path.join(jeffRoot, "REVISION")) !== JEFF_REV) return false;
  const rel = readText(path.join(jeffRoot, "python-bin.txt"));
  if (!rel) return false;
  return fs.existsSync(path.join(jeffRoot, rel)) && runtimeReady() && modelReady();
}

function uvAsset() {
  const arch = process.arch === "arm64" ? "aarch64" : process.arch === "x64" ? "x86_64" : null;
  if (!arch) throw new Error(`No uv build for ${process.arch}`);
  if (process.platform === "darwin") return `uv-${arch}-apple-darwin.tar.gz`;
  if (process.platform === "linux") return `uv-${arch}-unknown-linux-gnu.tar.gz`;
  if (process.platform === "win32") return `uv-${arch}-pc-windows-msvc.zip`;
  throw new Error(`No uv build for ${process.platform}`);
}

function findNamed(dir, name, depth = 0) {
  if (depth > 4 || !fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = fs.lstatSync(full);
    if (st.isDirectory()) {
      const nested = findNamed(full, name, depth + 1);
      if (nested) return nested;
    } else if (entry === name) {
      return full;
    }
  }
  return null;
}

async function ensureUv() {
  if (fs.existsSync(uvBin)) return;
  const asset = uvAsset();
  const url = `https://github.com/astral-sh/uv/releases/download/${UV_VERSION}/${asset}`;
  console.log(`download ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`uv download failed (${res.status})`);
  const archive = path.join(vendorRoot, asset);
  fs.mkdirSync(vendorRoot, { recursive: true });
  fs.writeFileSync(archive, Buffer.from(await res.arrayBuffer()));
  const extractDir = path.join(vendorRoot, "uv-extract");
  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.mkdirSync(extractDir, { recursive: true });
  run("tar", ["-xf", archive, "-C", extractDir]);
  const found = findNamed(extractDir, path.basename(uvBin));
  if (!found) throw new Error(`uv archive has no ${path.basename(uvBin)}`);
  fs.mkdirSync(path.dirname(uvBin), { recursive: true });
  fs.copyFileSync(found, uvBin);
  fs.chmodSync(uvBin, 0o755);
  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.rmSync(archive, { force: true });
}

function findPython(installDir) {
  const hits = [];
  const walk = (dir, depth) => {
    if (depth > 5 || !fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      const st = fs.lstatSync(full);
      if (st.isDirectory()) walk(full, depth + 1);
      else if (name === "python3.12" || name === "python.exe" || name === "python3") hits.push(full);
    }
  };
  walk(installDir, 0);
  const preferred = hits.find((hit) => hit.endsWith(`${path.sep}python3.12`) || hit.endsWith(`${path.sep}python.exe`));
  if (!preferred && hits.length === 0) throw new Error("uv python install produced no interpreter");
  return preferred ?? hits[0];
}

/** Keep symlinks inside the tree relative so the installer can move the folder. */
function relocateTree(dir) {
  const root = path.resolve(dir);
  const walk = (current) => {
    for (const name of fs.readdirSync(current)) {
      const full = path.join(current, name);
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink()) {
        const abs = path.resolve(path.dirname(full), fs.readlinkSync(full));
        const inside = abs === root || abs.startsWith(root + path.sep);
        fs.unlinkSync(full);
        if (inside) fs.symlinkSync(path.relative(path.dirname(full), abs), full);
        else if (fs.existsSync(abs)) fs.cpSync(abs, full, { recursive: true, dereference: true });
      } else if (st.isDirectory()) {
        walk(full);
      }
    }
  };
  if (fs.existsSync(root)) walk(root);
}

function scrubPth(sitePackages) {
  for (const name of fs.readdirSync(sitePackages)) {
    if (!name.endsWith(".pth")) continue;
    const file = path.join(sitePackages, name);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    const kept = lines.filter((line) => {
      const trimmed = line.trim();
      if (!path.isAbsolute(trimmed)) return true;
      return trimmed.startsWith(jeffRoot);
    });
    if (kept.length !== lines.length) fs.writeFileSync(file, kept.join("\n"));
  }
}

function installRuntime() {
  const pyDir = path.join(jeffRoot, "python");
  fs.mkdirSync(pyDir, { recursive: true });
  const uvEnv = {
    UV_PYTHON_INSTALL_DIR: pyDir,
    UV_CACHE_DIR: path.join(vendorRoot, ".uv-cache"),
    GIT_TERMINAL_PROMPT: "0",
  };
  run(uvBin, ["python", "install", "3.12", "--no-bin"], { env: uvEnv });
  const python = findPython(pyDir);
  const src = path.join(workRoot, "jeff");
  const venv = path.join(workRoot, "venv");
  fs.rmSync(workRoot, { recursive: true, force: true });
  fs.mkdirSync(src, { recursive: true });
  run("git", ["init", "-b", "main"], { cwd: src });
  run("git", ["fetch", "--depth", "1", "https://github.com/logan-markewich/jeff.git", JEFF_REV], { cwd: src });
  run("git", ["checkout", "--detach", "FETCH_HEAD"], { cwd: src });
  run(uvBin, ["sync", "--frozen", "--no-dev", "--no-editable", "--python", python], {
    cwd: src,
    env: { ...uvEnv, UV_PROJECT_ENVIRONMENT: venv, PYTHONDONTWRITEBYTECODE: "1" },
  });
  const sitePackages = sitePackagesDir(venv);
  const dest = path.join(jeffRoot, "site-packages");
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(sitePackages, dest, {
    recursive: true,
    dereference: true,
    filter: (from) => path.basename(from) !== "__pycache__" && !from.endsWith(".pyc"),
  });
  const mainPy = path.join(dest, "jeff", "server", "main.py");
  if (!fs.existsSync(mainPy)) {
    fs.cpSync(path.join(src, "src", "jeff"), path.join(dest, "jeff"), { recursive: true, dereference: true });
  }
  if (!fs.existsSync(mainPy)) throw new Error(`jeff did not install (${mainPy})`);
  scrubPth(dest);
  fs.copyFileSync(path.join(src, "LICENSE"), path.join(jeffRoot, "LICENSE"));
  fs.rmSync(workRoot, { recursive: true, force: true });
  fs.rmSync(path.join(vendorRoot, ".uv-cache"), { recursive: true, force: true });
}

function sitePackagesDir(venv) {
  const lib = path.join(venv, "lib");
  if (fs.existsSync(lib)) {
    const py = fs.readdirSync(lib).find((name) => name.startsWith("python"));
    if (py) return path.join(lib, py, "site-packages");
  }
  const win = path.join(venv, "Lib", "site-packages");
  if (fs.existsSync(win)) return win;
  throw new Error(`no site-packages in ${venv}`);
}

function downloadModel() {
  const dest = modelDir();
  fs.mkdirSync(dest, { recursive: true });
  const python = findPython(path.join(jeffRoot, "python"));
  run(
    python,
    [
      "-c",
      [
        "import os, site",
        "site.addsitedir(os.environ['JEFF_SITE'])",
        "from huggingface_hub import snapshot_download",
        "snapshot_download(os.environ['JEFF_MODEL_ID'], local_dir=os.environ['JEFF_MODEL_DIR'])",
      ].join("\n"),
    ],
    {
      env: {
        JEFF_SITE: path.join(jeffRoot, "site-packages"),
        JEFF_MODEL_ID: MODEL_ID,
        JEFF_MODEL_DIR: dest,
        HF_HOME: path.join(vendorRoot, ".hf"),
        PYTHONDONTWRITEBYTECODE: "1",
        PYTHONNOUSERSITE: "1",
      },
    },
  );
  relocateTree(dest);
  fs.rmSync(path.join(vendorRoot, ".hf"), { recursive: true, force: true });
  if (!modelReady()) throw new Error(`model download produced an empty ${dest}`);
}

if (!force && bundleReady()) {
  console.log("bundled jev is ready");
} else {
  if (force) fs.rmSync(jeffRoot, { recursive: true, force: true });
  fs.mkdirSync(jeffRoot, { recursive: true });
  await ensureUv();
  const stamped = readText(path.join(jeffRoot, "REVISION"));
  if (stamped && stamped !== JEFF_REV) {
    fs.rmSync(path.join(jeffRoot, "python"), { recursive: true, force: true });
    fs.rmSync(path.join(jeffRoot, "site-packages"), { recursive: true, force: true });
  }
  if (!runtimeReady()) {
    fs.rmSync(path.join(jeffRoot, "site-packages"), { recursive: true, force: true });
    installRuntime();
  }
  relocateTree(path.join(jeffRoot, "python"));
  const python = findPython(path.join(jeffRoot, "python"));
  fs.chmodSync(python, 0o755);
  fs.writeFileSync(path.join(jeffRoot, "python-bin.txt"), path.relative(jeffRoot, python));
  if (!modelReady()) downloadModel();
  fs.writeFileSync(path.join(jeffRoot, "REVISION"), `${JEFF_REV}\n`);
  if (!bundleReady()) throw new Error("jev bundle is incomplete");
  console.log(`bundled jev at ${jeffRoot}`);
}
