import type { Chip, Harness, HealthReport, ResultsReport, Seat, SessionLighting } from "@table/schema";
import type { InterviewAnswers, SuggestedSeat } from "@table/catalog";
import { INTERVIEW_QUESTIONS } from "@table/catalog";

export type ProtocolFiles = {
  claudeMd: boolean;
  agents: boolean;
  skill: boolean;
  hooks: boolean;
};

export type ProjectSnapshot = {
  root: string;
  harness: Harness;
  health: HealthReport;
  results: ResultsReport;
  lighting: SessionLighting;
  protocolFiles: ProtocolFiles;
  catalog: Chip[];
  written?: string[];
};

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || res.statusText);
  }
  return (await res.json()) as T;
}

export async function fetchProject(): Promise<ProjectSnapshot> {
  return json(await fetch("/api/project"));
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
  const saved = await json<ProjectSnapshot>(
    await fetch("/api/harness", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(harness),
    }),
  );
  return json<ProjectSnapshot>(
    await fetch("/api/compile", { method: "POST" }),
  ).catch(() => saved);
}

export async function addSeat(body: {
  name?: string;
  placement: Seat["placement"];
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

export async function removeSeat(id: string): Promise<ProjectSnapshot> {
  return json(await fetch(`/api/seats/${encodeURIComponent(id)}`, { method: "DELETE" }));
}

export async function suggestInterview(answers: InterviewAnswers): Promise<{
  manager: Harness["manager"];
  suggestions: SuggestedSeat[];
  project: Harness["project"];
}> {
  return json(
    await fetch("/api/interview/suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(answers),
    }),
  );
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

export { INTERVIEW_QUESTIONS };
