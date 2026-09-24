import { spawn } from "node:child_process";
import os from "node:os";
import { INTERVIEW_AGENT_SCHEMA, type InterviewAgentReply } from "@quorum/catalog";

export type InterviewAgentRun = (input: { system: string; user: string }) => Promise<InterviewAgentReply>;

function claudeInstallCommand(): string {
  if (process.platform === "win32") return "irm https://claude.ai/install.ps1 | iex";
  return "curl -fsSL https://claude.ai/install.sh | bash";
}

/** Steps for a machine where `claude` is missing or not signed in. */
export function claudeSetupInstructions(): string {
  const install = claudeInstallCommand();
  return [
    "The interview needs Claude Code on this computer.",
    "",
    "Open a terminal. If claude isn't a command yet, install it:",
    install,
    "",
    "Then sign in:",
    "claude auth login",
    "",
    "Sign in in the browser. You need a Claude Pro, Max, Team, Enterprise, or Console account. If the terminal can't find claude, open a new terminal window and run claude auth login again. Then choose Try again.",
  ].join("\n");
}

export function claudeFailureInstructions(detail: string, code?: string): string | null {
  const missing =
    code === "ENOENT" ||
    /spawn claude ENOENT/i.test(detail) ||
    /claude: command not found/i.test(detail) ||
    /claude: not found/i.test(detail) ||
    /'claude' is not recognized/i.test(detail);
  const signedOut = /not logged in|please run \/login/i.test(detail);
  if (!missing && !signedOut) return null;
  return claudeSetupInstructions();
}

function presentClaudeError(detail: string, code?: string): string {
  if (detail.includes("The interview needs Claude Code")) return detail;
  return claudeFailureInstructions(detail, code) ?? detail.slice(0, 280);
}

export const runInterviewAgent: InterviewAgentRun = (input) =>
  new Promise((resolve, reject) => {
    const child = spawn(
      "claude",
      [
        "-p",
        input.user,
        "--system-prompt",
        input.system,
        "--output-format",
        "json",
        "--json-schema",
        JSON.stringify(INTERVIEW_AGENT_SCHEMA),
        "--tools",
        "",
        "--effort",
        "low",
        "--no-session-persistence",
        "--disable-slash-commands",
      ],
      { cwd: os.tmpdir(), stdio: ["ignore", "pipe", "pipe"], timeout: 90_000 },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", (err) => {
      const spawnCode = "code" in err ? String(err.code) : undefined;
      reject(new Error(presentClaudeError(err.message, spawnCode)));
    });
    child.on("close", (code) => {
      try {
        resolve(claudeInterviewReply(stdout));
      } catch (parseErr) {
        if (parseErr instanceof Error && parseErr.message !== "The interviewer didn't answer.") {
          reject(new Error(presentClaudeError(parseErr.message)));
          return;
        }
        const detail = stderr
          .trim()
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line && !line.startsWith("Warning: no stdin"))
          .slice(-2)
          .join(" ");
        const fallback = code === 0 ? "The interviewer didn't answer." : `The interviewer exited ${code ?? "early"}.`;
        reject(new Error(presentClaudeError(detail || fallback)));
      }
    });
  });

export function claudeInterviewReply(stdout: string): InterviewAgentReply {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new Error("The interviewer didn't answer.");
  }
  if (!parsed || typeof parsed !== "object") throw new Error("The interviewer didn't answer.");
  const row = parsed as Record<string, unknown>;
  if (row.is_error === true) {
    const message = typeof row.result === "string" ? row.result : "The interviewer didn't answer.";
    throw new Error(presentClaudeError(message));
  }
  if (row.structured_output && typeof row.structured_output === "object") {
    return row.structured_output as InterviewAgentReply;
  }
  if (typeof row.result === "string" && row.result.trim().startsWith("{")) {
    return JSON.parse(row.result) as InterviewAgentReply;
  }
  if (typeof row.done === "boolean") return parsed as InterviewAgentReply;
  throw new Error("The interviewer didn't answer.");
}
