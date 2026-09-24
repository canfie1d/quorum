import os from "node:os";
import path from "node:path";
import { defineConfig } from "vitest/config";

const leadDir = path.join(os.tmpdir(), `table-lead-vitest-${process.pid}`);

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    env: { QUORUM_LEAD_DIR: leadDir },
  },
});
