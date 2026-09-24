import { execFile } from "node:child_process";

export type PickDirectoryResult = { cancelled: true } | { cancelled: false; path: string };

type RunFile = (
  command: string,
  args: string[],
  env?: NodeJS.ProcessEnv,
) => Promise<{ stdout: string; stderr: string }>;

const PROMPT = "Select a project folder";

function trimTrailingSeparator(value: string): string {
  if (value.length <= 1) return value;
  return value.replace(/[/\\]+$/, "");
}

function appleScript(defaultPath?: string): string {
  if (!defaultPath) return `POSIX path of (choose folder with prompt "${PROMPT}")`;
  const escaped = defaultPath.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
  return `POSIX path of (choose folder with prompt "${PROMPT}" default location POSIX file "${escaped}")`;
}

function isEnoent(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && err.code === "ENOENT";
}

function exitCode(err: unknown): number | null {
  if (typeof err !== "object" || err === null || !("code" in err)) return null;
  return typeof err.code === "number" ? err.code : null;
}

function stderrOf(err: unknown): string {
  if (typeof err !== "object" || err === null || !("stderr" in err)) return "";
  return typeof err.stderr === "string" ? err.stderr : "";
}

/** Dialog dismissals come back as a failed process, not an empty path. */
export function isPickerCancel(err: unknown): boolean {
  const code = exitCode(err);
  const stderr = stderrOf(err);
  const message = err instanceof Error ? err.message : "";
  if (stderr.includes("User canceled") || message.includes("User canceled") || stderr.includes("-128")) {
    return true;
  }
  return code === 1;
}

function asResult(stdout: string): PickDirectoryResult {
  const picked = trimTrailingSeparator(stdout.trim());
  if (!picked) return { cancelled: true };
  return { cancelled: false, path: picked };
}

async function runPicker(
  run: RunFile,
  platform: NodeJS.Platform,
  defaultPath?: string,
): Promise<PickDirectoryResult> {
  if (platform === "darwin") {
    const { stdout } = await run("osascript", ["-e", appleScript(defaultPath)]);
    return asResult(stdout);
  }

  if (platform === "win32") {
    const script = [
      "Add-Type -AssemblyName System.Windows.Forms",
      "$dialog = New-Object System.Windows.Forms.FolderBrowserDialog",
      `$dialog.Description = '${PROMPT}'`,
      "if ($env:QUORUM_PICK_DEFAULT -and (Test-Path -LiteralPath $env:QUORUM_PICK_DEFAULT)) {",
      "  $dialog.SelectedPath = $env:QUORUM_PICK_DEFAULT",
      "}",
      "if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {",
      "  Write-Output $dialog.SelectedPath",
      "}",
    ].join("; ");
    const { stdout } = await run("powershell.exe", ["-NoProfile", "-STA", "-Command", script], {
      ...process.env,
      QUORUM_PICK_DEFAULT: defaultPath ?? "",
    });
    return asResult(stdout);
  }

  if (platform === "linux") {
    const zenityArgs = ["--file-selection", "--directory", `--title=${PROMPT}`];
    if (defaultPath) {
      zenityArgs.push(`--filename=${defaultPath.endsWith("/") ? defaultPath : `${defaultPath}/`}`);
    }
    try {
      const { stdout } = await run("zenity", zenityArgs);
      return asResult(stdout);
    } catch (err) {
      if (!isEnoent(err)) throw err;
      const { stdout } = await run("kdialog", [
        "--getexistingdirectory",
        defaultPath ?? "",
        "--title",
        PROMPT,
      ]);
      return asResult(stdout);
    }
  }

  throw new Error(`Folder picker is not available on ${platform}`);
}

const execFileRun: RunFile = (command, args, env) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { env, windowsHide: false }, (err, stdout, stderr) => {
      if (err) {
        const wrapped = err as Error & { stderr?: string; stdout?: string };
        wrapped.stderr = stderr;
        wrapped.stdout = stdout;
        reject(wrapped);
        return;
      }
      resolve({ stdout, stderr });
    });
  });

export async function pickDirectory(
  defaultPath?: string,
  options: { platform?: NodeJS.Platform; run?: RunFile } = {},
): Promise<PickDirectoryResult> {
  const platform = options.platform ?? process.platform;
  const run = options.run ?? execFileRun;
  try {
    return await runPicker(run, platform, defaultPath);
  } catch (err) {
    if (isPickerCancel(err)) return { cancelled: true };
    throw err;
  }
}
