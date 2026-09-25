#!/usr/bin/env node
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyCompile } from "@quorum/compiler";
import { proofCaption } from "@quorum/schema";
import { loadJevEnv } from "./env-file.js";
import { grantFileConsent } from "./file-consent.js";
import { initHarness, readHarness, resolveRepo } from "./fs-store.js";
import { startServer } from "./server.js";
import { projectSnapshot } from "./snapshot.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");

function printHelp() {
  const text = `
Quorum — editor of record for a Claude Code project harness

Usage:
  quorum init [path]          Create .quorum/harness.json
  quorum compile [path]       Compile harness to CLAUDE.md, agents, skill, hooks
  quorum status [path]        Print setup health
  quorum open [path]          Start the Team UI against a repo (default: demo fixture)
  quorum help

v1 is local. No auth. One user, one git repo.
`.trim();
  console.log(text);
}

function defaultDemo(): string {
  return path.join(repoRoot, "fixtures/demo-frontend");
}

async function main(argv: string[]) {
  loadJevEnv();
  const [cmd = "help", ...rest] = argv;
  switch (cmd) {
    case "help":
    case "--help":
    case "-h":
      printHelp();
      return;
    case "init": {
      const root = resolveRepo(rest[0]);
      grantFileConsent(root);
      initHarness(root);
      const snap = projectSnapshot(root);
      console.log(`Initialized Quorum harness at ${path.join(root, ".quorum/harness.json")}`);
      console.log(`Team lead title: ${snap.harness.manager.title || "(draft)"}`);
      return;
    }
    case "compile": {
      const root = resolveRepo(rest[0]);
      grantFileConsent(root);
      const harness = readHarness(root);
      const result = applyCompile(root, harness);
      console.log(`Compiled ${result.written.length} files into ${root}`);
      for (const file of result.written) console.log(`  ${file}`);
      return;
    }
    case "status": {
      const root = resolveRepo(rest[0]);
      const snap = projectSnapshot(root);
      console.log(`Repo: ${root}`);
      const { proof } = snap.results;
      console.log(`Health: ${snap.health.status}`);
      console.log(`  ${proofCaption(snap.health.status, proof)}`);
      for (const reason of snap.health.reasons) console.log(`  - ${reason.code}: ${reason.detail}`);
      console.log(
        `Seats: ${snap.harness.seats.length}  Work prompts: ${proof.workPrompts}/${proof.needed}  Trailers: ${proof.trailers}`,
      );
      for (const slice of snap.results.coverage) {
        const trust = proof.enough ? "" : " (unproven)";
        console.log(`  Coverage: ${slice.label} ${slice.considered}/${slice.applicable}${trust}`);
      }
      return;
    }
    case "open": {
      const noWeb = rest.includes("--no-web");
      const pathArg = rest.find((a) => !a.startsWith("-"));
      const root = resolveRepo(pathArg || defaultDemo());
      const port = Number(process.env.QUORUM_PORT || 4780);
      await startServer({ root, port });
      console.log(`Quorum API on http://127.0.0.1:${port}  repo=${root}`);
      if (!noWeb) {
        const webDir = path.resolve(here, "../../web");
        const vite = spawn("pnpm", ["exec", "vite", "--port", "5173", "--strictPort"], {
          cwd: webDir,
          stdio: "inherit",
          env: { ...process.env, QUORUM_API: `http://127.0.0.1:${port}` },
        });
        vite.on("exit", (code) => {
          if (code) process.exit(code);
        });
        console.log("Team canvas: http://127.0.0.1:5173");
      }
      return;
    }
    default:
      console.error(`Unknown command: ${cmd}`);
      printHelp();
      process.exitCode = 1;
  }
}

main(process.argv.slice(2)).catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
