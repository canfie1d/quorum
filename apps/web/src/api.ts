import type { InterviewState } from "@quorum/catalog";
import type {
  Chip,
  Harness,
  HealthReport,
  ProtocolFiles,
  ResultsReport,
  RosterFocus,
  Seat,
  SessionLighting,
} from "@quorum/schema";

export type ProjectSnapshot = {
  root: string;
  harness: Harness;
  health: HealthReport;
  results: ResultsReport;
  lighting: SessionLighting;
  protocolFiles: ProtocolFiles;
  catalog: Chip[];
  fileConsent?: boolean;
  instructions: string;
  written?: string[];
  hired?: string[];
  skipped?: Array<{ jobChip: string; reason?: string }>;
};

export class NoProjectOpen extends Error {
  constructor() {
    super("No project open");
    this.name = "NoProjectOpen";
  }
}

export class FileConsentRequired extends Error {
  readonly root: string;

  constructor(root: string) {
    super("Create the project files before saving.");
    this.name = "FileConsentRequired";
    this.root = root;
  }
}

function noProjectFromBody(body: string): boolean {
  try {
    const parsed = JSON.parse(body) as { error?: string };
    return parsed.error === "No project open";
  } catch {
    return false;
  }
}

function consentFromBody(body: string): FileConsentRequired | null {
  try {
    const parsed = JSON.parse(body) as {
      needsFileConsent?: boolean;
      root?: string;
    };
    if (parsed.needsFileConsent && parsed.root)
      return new FileConsentRequired(parsed.root);
  } catch {
    return null;
  }
  return null;
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.text();
    const consent = consentFromBody(body);
    if (consent) throw consent;
    if (noProjectFromBody(body)) throw new NoProjectOpen();
    throw new Error(body || res.statusText);
  }
  return (await res.json()) as T;
}

export async function fetchProject(): Promise<ProjectSnapshot> {
  return json(await fetch("/api/project"));
}

export async function fetchLoad(): Promise<RosterFocus> {
  return json(await fetch("/api/load"));
}

export async function pickProjectDirectory(
  defaultPath?: string,
): Promise<string | null> {
  const res = await fetch("/api/pick-directory", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ defaultPath }),
  });
  const body = (await res.json()) as {
    path?: string;
    cancelled?: boolean;
    error?: string;
  };
  if (!res.ok) throw new Error(body.error || res.statusText);
  if (body.cancelled || !body.path) return null;
  return body.path;
}

export async function grantFileConsent(path: string): Promise<void> {
  await json(
    await fetch("/api/file-consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    }),
  );
}

export async function openRepo(path: string): Promise<ProjectSnapshot> {
  return json(
    await fetch("/api/open", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    }),
  );
}

export async function saveHarness(harness: Harness): Promise<ProjectSnapshot> {
  return json(
    await fetch("/api/harness", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(harness),
    }),
  );
}

export async function addSeat(body: {
  name?: string;
  jobChip: string;
  functionChips?: string[];
  metadataChips?: string[];
  weight?: Seat["weight"];
  promptMode?: Seat["promptMode"];
  promptBody?: string;
}): Promise<ProjectSnapshot> {
  return json(
    await fetch("/api/seats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

export async function addSeats(
  seats: Array<{
    name?: string;
    jobChip: string;
    functionChips?: string[];
    metadataChips?: string[];
    weight?: Seat["weight"];
    promptMode?: Seat["promptMode"];
    promptBody?: string;
  }>,
): Promise<ProjectSnapshot> {
  return json(
    await fetch("/api/seats/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seats }),
    }),
  );
}

export async function addTeam(teamId: string): Promise<ProjectSnapshot> {
  return json(
    await fetch("/api/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId }),
    }),
  );
}

export async function saveInstructions(text: string): Promise<ProjectSnapshot> {
  return json(
    await fetch("/api/instructions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    }),
  );
}

export async function removeSeat(id: string): Promise<ProjectSnapshot> {
  return json(
    await fetch(`/api/seats/${encodeURIComponent(id)}`, { method: "DELETE" }),
  );
}

export async function continueInterview(
  state: InterviewState,
): Promise<InterviewState> {
  const res = await fetch("/api/interview/turn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(body.error || "The interviewer didn't answer.");
  return body as InterviewState;
}

export async function applyManager(
  manager: Harness["manager"],
  project?: Harness["project"],
): Promise<ProjectSnapshot> {
  return json(
    await fetch("/api/interview/apply-manager", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manager, project }),
    }),
  );
}

export async function sendSkipFeedback(body: {
  runId: string;
  seatId: string;
  markedWrong: boolean;
}): Promise<ProjectSnapshot> {
  return json(
    await fetch("/api/runs/skip-feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

export type JevMode = "local" | "hosted";

export type JevSettings = {
  mode: JevMode;
  hasKey: boolean;
  keyHint?: string;
};

export async function fetchJevSettings(): Promise<JevSettings> {
  return json(await fetch("/api/jev"));
}

/** `apiKey`: a string replaces the saved key, null clears it, omitted keeps it. */
export async function saveJevSettings(body: {
  mode: JevMode;
  apiKey?: string | null;
}): Promise<JevSettings> {
  const res = await fetch("/api/jev", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = (await res.json().catch(() => ({}))) as JevSettings & { error?: string };
  if (!res.ok) throw new Error(parsed.error || res.statusText);
  return parsed;
}
