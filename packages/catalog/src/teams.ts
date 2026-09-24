import type { Occupation, Seat, Weight } from "@quorum/schema";
import { chipById } from "./chips.js";
import { composeSeat } from "./compose.js";

export type TeamSeatDraft = {
  jobChip: string;
  functionChips?: string[];
  metadataChips?: string[];
  weight?: Weight;
  name?: string;
  why: string;
};

export type PreformedTeam = {
  id: string;
  name: string;
  group: string;
  forRole: string;
  description: string;
  forJobChips: string[];
  occupations: Occupation[];
  primaryFor?: Occupation;
  titleHints: string[];
  seats: TeamSeatDraft[];
};

export type ComposedTeamSeat = {
  seat: Seat;
  why: string;
  skipped: boolean;
  skipReason?: "already-seated" | "your-job";
};

type Draft = Omit<PreformedTeam, never>;

function team(d: Draft): PreformedTeam {
  return d;
}

export const TEAMS: PreformedTeam[] = [
  team({
    id: "frontend",
    name: "Frontend team",
    group: "Engineering",
    forRole: "Frontend engineers",
    description:
      "You write the UI. These seats catch craft, breakage, and copy you will skip.",
    forJobChips: ["frontend"],
    occupations: ["frontend"],
    primaryFor: "frontend",
    titleHints: ["frontend", "front-end", "front end", "ui engineer", "react"],
    seats: [
      {
        jobChip: "designer",
        functionChips: ["a11y"],
        name: "Designer",
        why: "Layout, hierarchy, and whether the change can be used without a pointer.",
      },
      {
        jobChip: "qa",
        functionChips: ["tests"],
        why: "Someone should try to break the happy path before you call it done.",
      },
      {
        jobChip: "writer",
        functionChips: ["copy-editing"],
        why: "UI copy, empty states, and names.",
      },
      {
        jobChip: "product-manager",
        why: "Scope and what you are not doing, when the change starts to sprawl.",
      },
    ],
  }),
  team({
    id: "backend",
    name: "Backend team",
    group: "Engineering",
    forRole: "Backend and API engineers",
    description:
      "You own the service. These seats watch structure, trust boundaries, and breakage.",
    forJobChips: ["backend", "api", "dba"],
    occupations: ["engineering"],
    primaryFor: "engineering",
    titleHints: ["backend", "back-end", "back end", "api engineer", "server"],
    seats: [
      {
        jobChip: "architect",
        why: "Boundaries and change-cost when the module or contract grows.",
      },
      {
        jobChip: "security",
        functionChips: ["auth"],
        why: "Auth, secrets, and untrusted input — not a rubber stamp.",
      },
      {
        jobChip: "qa",
        functionChips: ["tests"],
        why: "Contracts and failure paths, not only the 200.",
      },
      {
        jobChip: "dba",
        functionChips: ["schema-design", "migrations"],
        why: "Schemas and the query you will regret. Seat when persistence is the work.",
      },
      {
        jobChip: "sre",
        functionChips: ["reliability"],
        why: "Timeouts, retries, and whether this change pages someone.",
      },
    ],
  }),
  team({
    id: "fullstack",
    name: "Full-stack team",
    group: "Engineering",
    forRole: "Full-stack engineers",
    description:
      "You cut across the stack. Complements cover UI craft, trust, and structure.",
    forJobChips: ["fullstack"],
    occupations: ["frontend", "engineering"],
    titleHints: ["full-stack", "fullstack", "full stack"],
    seats: [
      {
        jobChip: "designer",
        functionChips: ["a11y"],
        name: "Designer",
        why: "The client half still needs craft and a keyboard path.",
      },
      {
        jobChip: "security",
        functionChips: ["auth"],
        why: "The server half still has a trust boundary.",
      },
      {
        jobChip: "qa",
        functionChips: ["tests"],
        why: "Cross-boundary changes fail in the gap. QA lives in the gap.",
      },
      {
        jobChip: "architect",
        why: "When the cut creates a new module or freezes a contract.",
      },
      {
        jobChip: "writer",
        functionChips: ["copy-editing"],
        why: "User-facing strings on the client side of the cut.",
      },
    ],
  }),
  team({
    id: "mobile",
    name: "Mobile team",
    group: "Engineering",
    forRole: "Mobile engineers",
    description:
      "You ship the client. Complements cover product shape, breakage, and store path.",
    forJobChips: ["mobile", "ios", "android"],
    occupations: ["engineering"],
    titleHints: ["mobile", "ios", "android", "swift", "kotlin"],
    seats: [
      {
        jobChip: "product-designer",
        why: "Flows and density on a small screen, not a shrunk desktop.",
      },
      {
        jobChip: "qa",
        functionChips: ["tests"],
        why: "Device, store, and offline paths you will not hit on the happy build.",
      },
      {
        jobChip: "writer",
        functionChips: ["copy-editing"],
        why: "Permission copy, empty states, and store listing language.",
      },
      {
        jobChip: "release",
        why: "Versioning, staged rollout, and how you roll back a store build.",
      },
    ],
  }),
  team({
    id: "platform",
    name: "Platform team",
    group: "Engineering",
    forRole: "Platform, infra, and SRE",
    description:
      "You keep it running. Complements cover secrets, 3 a.m. instructions, and blast radius.",
    forJobChips: ["sre", "devops", "infra", "platform", "release"],
    occupations: ["engineering"],
    titleHints: [
      "sre",
      "devops",
      "infra",
      "infrastructure",
      "platform",
      "reliability",
      "release",
    ],
    seats: [
      {
        jobChip: "security",
        functionChips: ["secrets"],
        why: "Keys, IAM, and anything that should never hit git or logs.",
      },
      {
        jobChip: "tech-writer",
        functionChips: ["runbooks"],
        why: "The path an operator can follow when this change fails at 3 a.m.",
      },
      {
        jobChip: "architect",
        why: "When golden paths or shared platforms set a pattern others will copy.",
      },
      {
        jobChip: "qa",
        functionChips: ["tests"],
        why: "Pipelines and rollback, not only application assertions.",
      },
    ],
  }),
  team({
    id: "lead",
    name: "Lead team",
    group: "Engineering",
    forRole: "Tech leads and staff engineers",
    description:
      "You hold judgment. Complements cover breakage, trust, scope, and what gets written down.",
    forJobChips: ["tech-lead", "staff-engineer", "architect"],
    occupations: ["engineering"],
    titleHints: ["tech lead", "staff", "architect", "engineering manager"],
    seats: [
      {
        jobChip: "qa",
        functionChips: ["tests"],
        why: "Delivery still needs someone whose job is to break it.",
      },
      {
        jobChip: "security",
        functionChips: ["auth"],
        why: "Cross-team patterns are where trust boundaries quietly move.",
      },
      {
        jobChip: "product-manager",
        why: "When a technical call is actually sequencing or scope.",
      },
      {
        jobChip: "tech-writer",
        functionChips: ["documentation"],
        why: "The decision other teams will copy needs a written trail.",
      },
    ],
  }),
  team({
    id: "quality",
    name: "Quality team",
    group: "Quality",
    forRole: "QA and SDET",
    description:
      "You try to break it. Complements are the surfaces you test and the copy around failure.",
    forJobChips: ["qa", "sdet"],
    occupations: ["frontend", "engineering"],
    titleHints: ["qa", "quality", "sdet", "test engineer"],
    seats: [
      {
        jobChip: "frontend",
        why: "The client surface most user-visible breakage lives on.",
      },
      {
        jobChip: "writer",
        functionChips: ["error-states"],
        why: "Failure copy should tell the truth, not apologize in a loop.",
      },
      {
        jobChip: "product-manager",
        why: "When a bug is actually a scope fight.",
      },
    ],
  }),
  team({
    id: "product",
    name: "Product team",
    group: "Product",
    forRole: "Product managers",
    description:
      "You decide scope. Complements shape the surface, the words, and whether it actually works.",
    forJobChips: ["product-manager", "product-ops"],
    occupations: ["other"],
    primaryFor: "other",
    titleHints: [
      "product manager",
      "product lead",
      "pm",
      "founder",
      "ceo",
      "product ops",
    ],
    seats: [
      {
        jobChip: "product-designer",
        why: "Flows and IA so the change is a product, not a list of fields.",
      },
      {
        jobChip: "writer",
        functionChips: ["copy-editing"],
        why: "What the product says, including the empty and error paths.",
      },
      {
        jobChip: "qa",
        functionChips: ["tests"],
        why: "Done is not a slide. Someone should try to break it.",
      },
      {
        jobChip: "data-analyst",
        why: "When the argument is a metric, not a vibe.",
      },
      {
        jobChip: "support",
        why: "What this change does to the person on the ticket.",
      },
    ],
  }),
  team({
    id: "growth",
    name: "Growth team",
    group: "Product",
    forRole: "Growth",
    description:
      "You move activation and retention. Complements keep experiments honest and the copy specific.",
    forJobChips: ["growth"],
    occupations: ["other", "frontend"],
    titleHints: ["growth", "acquisition", "retention"],
    seats: [
      {
        jobChip: "data-analyst",
        functionChips: ["analytics-events"],
        why: "Named events and whether the chart is lying.",
      },
      {
        jobChip: "writer",
        functionChips: ["copy-editing"],
        why: "Experiment copy that does not overclaim.",
      },
      {
        jobChip: "product-designer",
        functionChips: ["onboarding"],
        why: "The first honest path — activation is a flow, not a banner.",
      },
      {
        jobChip: "qa",
        functionChips: ["tests"],
        why: "Flags and variants, including the off state.",
      },
    ],
  }),
  team({
    id: "design",
    name: "Design team",
    group: "Design",
    forRole: "Designers",
    description:
      "You shape the surface. Complements ship it, write it, and check whether it holds up.",
    forJobChips: [
      "designer",
      "product-designer",
      "design-systems",
      "ux-researcher",
      "content-designer",
      "brand-designer",
      "motion-designer",
      "illustrator",
    ],
    occupations: ["frontend", "other"],
    titleHints: ["designer", "design lead", "ux", "research"],
    seats: [
      {
        jobChip: "frontend",
        why: "The person who has to make the picture real in the browser.",
      },
      {
        jobChip: "writer",
        functionChips: ["copy-editing"],
        why: "Words in the layout, not lorem that survives into ship.",
      },
      {
        jobChip: "ux-researcher",
        why: "When an assumption about users is load-bearing.",
      },
      {
        jobChip: "qa",
        functionChips: ["visual-qa"],
        why: "Spacing, overflow, and states a mock will not show.",
      },
    ],
  }),
  team({
    id: "data",
    name: "Data team",
    group: "Data",
    forRole: "Data and analytics",
    description:
      "You work the numbers. Complements are the question, the pipeline, and what you should not keep.",
    forJobChips: [
      "data-analyst",
      "data-scientist",
      "analytics-engineer",
      "data-engineer",
    ],
    occupations: ["other", "engineering"],
    titleHints: ["data", "analyst", "analytics", "scientist"],
    seats: [
      {
        jobChip: "product-manager",
        why: "What question this change is answering, and what it is not.",
      },
      {
        jobChip: "privacy-officer",
        functionChips: ["privacy-review"],
        why: "Collection, retention, and what should not land in the warehouse.",
      },
      {
        jobChip: "data-engineer",
        why: "Pipelines and whether the number can be trusted downstream.",
      },
      {
        jobChip: "analytics-engineer",
        why: "Modeled tables other people will treat as truth.",
      },
      {
        jobChip: "tech-writer",
        functionChips: ["documentation"],
        why: "Metric definitions a stranger can follow.",
      },
    ],
  }),
  team({
    id: "ml",
    name: "ML team",
    group: "Engineering",
    forRole: "ML engineers",
    description:
      "You put models in production. Complements cover data, secrets, and whether anyone should ship this.",
    forJobChips: ["ml-engineer"],
    occupations: ["engineering"],
    titleHints: ["ml", "machine learning", "model"],
    seats: [
      {
        jobChip: "data-engineer",
        why: "Features and pipelines the model will freeze against.",
      },
      {
        jobChip: "security",
        functionChips: ["secrets"],
        why: "Training data, keys, and what inference logs must never contain.",
      },
      {
        jobChip: "data-scientist",
        why: "Evals and uncertainty, not a notebook as a ship plan.",
      },
      {
        jobChip: "product-manager",
        why: "When a model-shaped decision is actually a product call.",
      },
      {
        jobChip: "qa",
        functionChips: ["tests"],
        why: "Failure modes around inference, not only unit tests on glue.",
      },
    ],
  }),
  team({
    id: "security",
    name: "Security team",
    group: "Security",
    forRole: "Security and privacy",
    description:
      "You review trust. Complements are the surface under review, privacy, and counsel you do not pretend to be.",
    forJobChips: ["security", "appsec", "privacy-officer", "compliance"],
    occupations: ["engineering", "other"],
    titleHints: ["security", "appsec", "privacy", "compliance", "ciso"],
    seats: [
      {
        jobChip: "backend",
        why: "The service and contract you are actually reviewing.",
      },
      {
        jobChip: "privacy-officer",
        functionChips: ["privacy-review"],
        why: "What we collect, keep, and send out — beside threat modeling.",
      },
      {
        jobChip: "sre",
        functionChips: ["incident-response"],
        why: "When a finding becomes paging, not a ticket.",
      },
      {
        jobChip: "compliance",
        functionChips: ["legal"],
        why: "Flag for you. Questions for counsel, never 'approved.'",
      },
    ],
  }),
  team({
    id: "writing",
    name: "Writing team",
    group: "Writing",
    forRole: "Writers and docs",
    description:
      "You own the words. Complements are the surface they live on and who they are for.",
    forJobChips: [
      "writer",
      "tech-writer",
      "docs",
      "marketing",
      "seo-lead",
      "community",
      "content-designer",
    ],
    occupations: ["frontend", "other"],
    titleHints: [
      "writer",
      "content",
      "docs",
      "documentation",
      "marketing",
      "seo",
      "community",
    ],
    seats: [
      {
        jobChip: "product-designer",
        why: "Wayfinding and whether the words have a place to sit.",
      },
      {
        jobChip: "product-manager",
        why: "Claims, sequencing, and what the copy is not allowed to promise.",
      },
      {
        jobChip: "support",
        why: "Help-center and macros that will have to explain this.",
      },
      {
        jobChip: "seo-lead",
        why: "When the words are public HTML, not only in-product.",
      },
    ],
  }),
  team({
    id: "support",
    name: "Support team",
    group: "Product",
    forRole: "Support and success",
    description:
      "You live in the tickets. Complements own the product, the macros, and the bugs.",
    forJobChips: ["support", "success"],
    occupations: ["other"],
    titleHints: ["support", "success", "csm", "customer"],
    seats: [
      {
        jobChip: "writer",
        why: "Macros and in-product language that prevent the next ticket.",
      },
      {
        jobChip: "product-manager",
        why: "When the ticket volume is a product decision, not a script.",
      },
      {
        jobChip: "qa",
        why: "Repro and whether the fix actually closes the loop.",
      },
    ],
  }),
];

const TITLE_JOBS: Array<{ re: RegExp; job: string }> = [
  { re: /\bfull[- ]?stack\b/i, job: "fullstack" },
  { re: /\b(front[- ]?end|ui engineer)\b/i, job: "frontend" },
  { re: /\b(back[- ]?end|api engineer|server engineer)\b/i, job: "backend" },
  { re: /\b(ios)\b/i, job: "ios" },
  { re: /\bandroid\b/i, job: "android" },
  { re: /\bmobile\b/i, job: "mobile" },
  { re: /\b(machine learning|ml engineer|ml)\b/i, job: "ml-engineer" },
  { re: /\b(site reliability|sre)\b/i, job: "sre" },
  { re: /\bdevops\b/i, job: "devops" },
  { re: /\b(infra|infrastructure)\b/i, job: "infra" },
  { re: /\bplatform\b/i, job: "platform" },
  { re: /\brelease\b/i, job: "release" },
  { re: /\b(appsec|security|ciso)\b/i, job: "security" },
  { re: /\bprivacy\b/i, job: "privacy-officer" },
  { re: /\bcompliance\b/i, job: "compliance" },
  { re: /\b(data scientist)\b/i, job: "data-scientist" },
  { re: /\b(data engineer)\b/i, job: "data-engineer" },
  { re: /\b(analytics engineer)\b/i, job: "analytics-engineer" },
  { re: /\b(analyst|analytics)\b/i, job: "data-analyst" },
  { re: /\b(sdet|qa|quality)\b/i, job: "qa" },
  { re: /\b(tech(?:nical)? writer|docs)\b/i, job: "tech-writer" },
  { re: /\b(writer|content)\b/i, job: "writer" },
  { re: /\b(support|success|csm)\b/i, job: "support" },
  { re: /\b(design|ux)\b/i, job: "designer" },
  { re: /\b(tech lead|eng(?:ineering)? manager)\b/i, job: "tech-lead" },
  { re: /\bstaff\b/i, job: "staff-engineer" },
  { re: /\barchitect\b/i, job: "architect" },
  {
    re: /\b(product manager|product lead|pm|founder|ceo)\b/i,
    job: "product-manager",
  },
];

function titleHintMatches(title: string, hint: string): boolean {
  const escaped = hint.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(title);
}

export function teamById(id: string): PreformedTeam | undefined {
  return TEAMS.find((t) => t.id === id);
}

export function inferJobChipFromTitle(title: string): string | undefined {
  const text = title.trim();
  if (!text) return undefined;
  for (const row of TITLE_JOBS) {
    if (row.re.test(text)) return row.job;
  }
  return undefined;
}

export function jobsToSkipForManager(
  title: string,
  occupation?: Occupation,
): string[] {
  const inferred = inferJobChipFromTitle(title);
  const extra: string[] = [];
  if (inferred === "ios" || inferred === "android")
    extra.push("mobile", inferred);
  if (inferred === "mobile") extra.push("ios", "android");
  if (inferred === "frontend") extra.push("fullstack");
  if (inferred === "backend") extra.push("api");
  if (inferred === "security") extra.push("appsec");
  if (inferred === "writer") extra.push("content-designer");
  if (!inferred && occupation === "frontend") extra.push("frontend");
  if (!inferred && occupation === "engineering") extra.push("backend");
  if (!inferred && occupation === "other") extra.push("product-manager");
  return [
    ...new Set([inferred, ...extra].filter((id): id is string => Boolean(id))),
  ];
}

export type TeamMatch = {
  team: PreformedTeam;
  score: number;
  why: string;
};

export function teamsFor(opts: {
  title?: string;
  occupation?: Occupation;
  jobChip?: string;
}): TeamMatch[] {
  const title = (opts.title ?? "").toLowerCase();
  const job = opts.jobChip || inferJobChipFromTitle(opts.title ?? "");
  const scored = TEAMS.map((item) => {
    let score = 0;
    let why = item.description;
    if (job && item.forJobChips.includes(job)) {
      score += 8;
      why = `Built as the supporting table for ${item.forRole.toLowerCase()}.`;
    }
    if (title && item.titleHints.some((h) => titleHintMatches(title, h))) {
      score += 5;
    }
    if (opts.occupation && item.occupations.includes(opts.occupation)) {
      score += 2;
      if (score < 8)
        why = `Fits ${opts.occupation} work. Complements, not copies, of the team lead.`;
    }
    if (opts.occupation && item.primaryFor === opts.occupation) {
      score += 3;
    }
    return { team: item, score, why };
  });
  return scored.sort(
    (a, b) => b.score - a.score || a.team.name.localeCompare(b.team.name),
  );
}

export function recommendedTeams(opts: {
  title?: string;
  occupation?: Occupation;
  jobChip?: string;
}): TeamMatch[] {
  const ranked = teamsFor(opts);
  const hits = ranked.filter((m) => m.score > 0);
  return hits.length ? hits : ranked;
}

export function composeTeam(
  teamDef: PreformedTeam,
  opts: { skipJobChips?: string[]; existingJobChips?: string[] } = {},
): ComposedTeamSeat[] {
  const skip = new Set(opts.skipJobChips ?? []);
  const existing = new Set(opts.existingJobChips ?? []);
  return teamDef.seats.map((draft) => {
    const seat = composeSeat({
      id: `team-${teamDef.id}-${draft.jobChip}`,
      name: draft.name,
      jobChip: draft.jobChip,
      functionChips: draft.functionChips,
      metadataChips: draft.metadataChips,
      weight: draft.weight,
    });
    if (skip.has(draft.jobChip)) {
      return { seat, why: draft.why, skipped: true, skipReason: "your-job" };
    }
    if (existing.has(draft.jobChip)) {
      return {
        seat,
        why: draft.why,
        skipped: true,
        skipReason: "already-seated",
      };
    }
    return { seat, why: draft.why, skipped: false };
  });
}

export function assertTeamsValid(teams: PreformedTeam[] = TEAMS): void {
  const ids = teams.map((t) => t.id);
  if (new Set(ids).size !== ids.length)
    throw new Error("Duplicate preformed team id");
  for (const item of teams) {
    if (item.seats.length === 0)
      throw new Error(`Team ${item.id} has no seats`);
    const jobs = item.seats.map((s) => s.jobChip);
    if (new Set(jobs).size !== jobs.length)
      throw new Error(`Team ${item.id} repeats a job chip`);
    for (const draft of item.seats) {
      const job = chipById(draft.jobChip);
      if (!job || job.kind !== "job")
        throw new Error(`Team ${item.id} unknown job ${draft.jobChip}`);
      for (const id of draft.functionChips ?? []) {
        const fn = chipById(id);
        if (!fn || fn.kind !== "function")
          throw new Error(`Team ${item.id} unknown function ${id}`);
      }
      for (const id of draft.metadataChips ?? []) {
        const meta = chipById(id);
        if (!meta || meta.kind !== "metadata")
          throw new Error(`Team ${item.id} unknown metadata ${id}`);
      }
    }
  }
}

export function groupTeams(
  teams: PreformedTeam[],
): Array<{ group: string; teams: PreformedTeam[] }> {
  const order: string[] = [];
  const map = new Map<string, PreformedTeam[]>();
  for (const item of teams) {
    const list = map.get(item.group);
    if (list) list.push(item);
    else {
      map.set(item.group, [item]);
      order.push(item.group);
    }
  }
  return order.map((group) => ({ group, teams: map.get(group) ?? [] }));
}
