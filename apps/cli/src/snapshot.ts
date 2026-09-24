import fs from "node:fs";
import { CATALOG_CHIPS, TOOL_REQUIRED_CHIP_IDS } from "@quorum/catalog";
import { applyCompile, importAgentsIntoHarness, protocolFilesPresent } from "@quorum/compiler";
import { computeHealth, computeResults, computeSessionLighting } from "@quorum/schema";
import { hasFileConsent } from "./file-consent.js";
import { harnessPath, readHarness, readInstructions, readRuns, writeHarness } from "./fs-store.js";

export function projectSnapshot(root: string) {
  const fileConsent = hasFileConsent(root);
  const exists = fs.existsSync(harnessPath(root));
  let harness = readHarness(root);
  if (fileConsent && exists) {
    harness = syncAgents(root);
  } else if (fileConsent) {
    harness = importAgentsIntoHarness(root, harness).harness;
  }
  const instructions = readInstructions(root);
  const runs = readRuns(root);
  const protocolFiles = protocolFilesPresent(root);
  const health = computeHealth(harness, {
    protocolFiles,
    runs,
    toolRequiredChipIds: TOOL_REQUIRED_CHIP_IDS,
  });
  const results = computeResults(harness, runs);
  const lighting = computeSessionLighting(runs);
  return {
    root,
    harness,
    health,
    results,
    lighting,
    protocolFiles,
    catalog: CATALOG_CHIPS,
    fileConsent,
    instructions,
  };
}

function syncAgents(root: string) {
  const current = readHarness(root);
  const pulled = importAgentsIntoHarness(root, current);
  if (pulled.added.length === 0 && pulled.updated.length === 0) return current;
  if (!fs.existsSync(harnessPath(root))) return pulled.harness;
  writeHarness(root, pulled.harness);
  if (pulled.added.length > 0) {
    applyCompile(root, pulled.harness);
    return readHarness(root);
  }
  return pulled.harness;
}
