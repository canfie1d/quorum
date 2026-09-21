#!/usr/bin/env node
import { additionalContext, findTableRoot, loadHarness, readStdin, writeJson } from "./table-lib.mjs";

const payload = await readStdin();
const cwd = payload.cwd || process.cwd();
const root = findTableRoot(cwd);
if (!root) {
  writeJson({ continue: true });
  process.exit(0);
}
const harness = loadHarness(root);
const context = additionalContext(harness);
writeJson({
  continue: true,
  hookSpecificOutput: {
    hookEventName: "UserPromptSubmit",
    additionalContext: context,
  },
});
