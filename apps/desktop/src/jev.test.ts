import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  bundledJeffRoot,
  decideJevStart,
  jevIsUp,
  jevProcessEnv,
  resolveJeffLaunch,
  type JeffLaunch,
} from "./jev.ts";

function tree(): { root: string; cleanup: () => void } {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "quorum-jev-"));
  const root = path.join(parent, "bundle");
  fs.mkdirSync(path.join(root, "site-packages", "jeff", "server"), { recursive: true });
  fs.mkdirSync(path.join(root, "models", "gliformer-large-v1"), { recursive: true });
  fs.writeFileSync(path.join(root, "site-packages", "jeff", "server", "main.py"), "");
  fs.writeFileSync(path.join(root, "models", "gliformer-large-v1", "config.json"), "{}");
  fs.mkdirSync(path.join(root, "python", "bin"), { recursive: true });
  fs.writeFileSync(path.join(root, "python", "bin", "python3.12"), "");
  fs.writeFileSync(path.join(root, "python-bin.txt"), path.join("python", "bin", "python3.12"));
  return { root, cleanup: () => fs.rmSync(parent, { recursive: true, force: true }) };
}

describe("bundled jeff", () => {
  it("resolves the packaged resource and the dev vendor dir", () => {
    assert.equal(
      bundledJeffRoot({ isPackaged: true, resourcesPath: "/App/Contents/Resources", moduleDir: "/dev/dist" }),
      path.join("/App/Contents/Resources", "jeff"),
    );
    assert.equal(
      bundledJeffRoot({ isPackaged: false, resourcesPath: "/unused", moduleDir: "/repo/apps/desktop/dist" }),
      path.resolve("/repo/apps/desktop/vendor/jeff"),
    );
  });

  it("launches the interpreter shipped inside the bundle", () => {
    const { root, cleanup } = tree();
    try {
      const launch = resolveJeffLaunch(root);
      assert.ok(launch);
      assert.equal(launch.command, path.join(root, "python", "bin", "python3.12"));
      assert.equal(launch.model, path.join(root, "models", "gliformer-large-v1"));
      assert.match(launch.args[1] ?? "", /jeff\.server\.main/);
    } finally {
      cleanup();
    }
  });

  it("rejects an interpreter path that leaves the bundle", () => {
    const { root, cleanup } = tree();
    const outside = path.join(path.dirname(root), "python");
    fs.writeFileSync(outside, "");
    fs.writeFileSync(path.join(root, "python-bin.txt"), "../python");
    try {
      assert.equal(resolveJeffLaunch(root), null);
    } finally {
      cleanup();
    }
  });

  it("reuses a server that is already up", () => {
    const launch = { command: "python" } as JeffLaunch;
    assert.deepEqual(decideJevStart(true, launch), { action: "reuse" });
    assert.deepEqual(decideJevStart(false, null), { action: "skip" });
    assert.equal(decideJevStart(false, launch).action, "spawn");
  });

  it("drops Electron's library path and pins the listen address", () => {
    const env = jevProcessEnv(
      {
        PATH: "/usr/bin",
        DYLD_LIBRARY_PATH: "/Electron.app/Contents/Frameworks",
        PYTHONPATH: "/other",
        JEFF_PORT: "9",
      },
      { sitePackages: "/jeff/site-packages", model: "/jeff/models/gliformer-large-v1" },
    );
    assert.equal(env.DYLD_LIBRARY_PATH, undefined);
    assert.equal(env.PYTHONPATH, undefined);
    assert.equal(env.PATH, "/usr/bin");
    assert.equal(env.JEFF_HOST, "127.0.0.1");
    assert.equal(env.JEFF_PORT, "8000");
    assert.equal(env.JEFF_MODEL, "/jeff/models/gliformer-large-v1");
    assert.equal(env.HF_HUB_OFFLINE, "1");
  });

  it("treats a failed health check as down", async () => {
    const down: typeof fetch = async () => {
      throw new Error("connect");
    };
    const up: typeof fetch = async () => new Response("{}", { status: 200 });
    assert.equal(await jevIsUp(down), false);
    assert.equal(await jevIsUp(up), true);
  });
});
