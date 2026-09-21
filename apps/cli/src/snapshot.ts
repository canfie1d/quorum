import { CATALOG_CHIPS, TOOL_REQUIRED_CHIP_IDS } from "@table/catalog";
import { protocolFilesPresent } from "@table/compiler";
import { computeHealth, computeResults, computeSessionLighting } from "@table/schema";
import { readHarness, readRuns } from "./fs-store.js";

export function projectSnapshot(root: string) {
  const harness = readHarness(root);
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
  };
}
