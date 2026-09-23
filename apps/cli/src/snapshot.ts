import { CATALOG_CHIPS, TOOL_REQUIRED_CHIP_IDS } from "@table/catalog";
import { applyCompile, importAgentsIntoHarness, protocolFilesPresent } from "@table/compiler";
import { computeHealth, computeResults, computeSessionLighting } from "@table/schema";
import { hasFileConsent } from "./file-consent.js";
import { readHarness, readRuns, writeHarness } from "./fs-store.js";
import { installRememberedTeamLead } from "./team-lead.js";

export function projectSnapshot(root: string) {
  const fileConsent = hasFileConsent(root);
  const leadApplied = fileConsent ? installRememberedTeamLead(root) : false;
  const harness = fileConsent ? syncAgents(root) : readHarness(root);
  if (leadApplied) applyCompile(root, readHarness(root));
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
  };
}

function syncAgents(root: string) {
  const current = readHarness(root);
  const pulled = importAgentsIntoHarness(root, current);
  if (pulled.added.length === 0 && pulled.updated.length === 0) return current;
  writeHarness(root, pulled.harness);
  if (pulled.added.length > 0) {
    applyCompile(root, pulled.harness);
    return readHarness(root);
  }
  return pulled.harness;
}
