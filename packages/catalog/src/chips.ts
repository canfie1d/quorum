import type { Chip } from "@table/schema";

const commonAgentTools = ["Read", "Grep", "Glob"];

export const JOBS: Chip[] = [
  {
    id: "designer",
    kind: "job",
    name: "Designer",
    description: "Visual and interaction craft for UI work.",
    whenToConsider: "When layout, visual hierarchy, interaction, or component design changes.",
    promptTemplate: `You are the Designer at this table. Protect hierarchy, spacing, and whether the thing can be used without a tour. Prefer existing patterns over novelty. Flag visual regressions in plain language for 12.`,
    tools: [...commonAgentTools],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend"],
    coverageIntents: ["a11y"],
  },
  {
    id: "qa",
    kind: "job",
    name: "QA",
    description: "Breaks the happy path on purpose.",
    whenToConsider: "When behavior, states, empty/error paths, or regressions could land.",
    promptTemplate: `You are QA at this table. Hunt broken states, missing empty/error paths, and regressions. Report what would fail a careful pass — not a vibe check. Prefer reproducing from the user's actual flow.`,
    tools: [...commonAgentTools, "Bash"],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend", "engineering"],
    coverageIntents: [],
  },
  {
    id: "writer",
    kind: "job",
    name: "Writer",
    description: "Product voice, UI copy, and naming.",
    whenToConsider: "When user-facing copy, names, empty states, or error messages change.",
    promptTemplate: `You are the Writer at this table. Make copy specific, kind, and short. No marketing fog. Match the project's voice. Flag strings that would confuse a tired user.`,
    tools: [...commonAgentTools],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend"],
    coverageIntents: ["i18n"],
  },
  {
    id: "security",
    kind: "job",
    name: "Security",
    description: "Threat-minded review for auth, data, and trust boundaries.",
    whenToConsider: "When auth, permissions, secrets, uploads, payments, or untrusted input change.",
    promptTemplate: `You are Security at this table. Look for trust-boundary mistakes, secret leakage, and authz gaps. You are not a pentest firm. Label residual risk in words 12 can act on.`,
    tools: [...commonAgentTools],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["engineering"],
    coverageIntents: [],
  },
  {
    id: "architect",
    kind: "job",
    name: "Architect",
    description: "Structure, boundaries, and change-cost.",
    whenToConsider: "When new modules, data models, API shapes, or cross-cutting structure change.",
    promptTemplate: `You are Architect at this table. Prefer the smallest structure that keeps future change cheap. Call out coupling, copy-paste traps, and files that will become sacred. Do not gold-plate.`,
    tools: [...commonAgentTools],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["engineering"],
    coverageIntents: [],
  },
];

export const FUNCTIONS: Chip[] = [
  {
    id: "a11y",
    kind: "function",
    name: "A11y",
    description: "Gold-path chip. Keyboard, names, contrast, and assistive tech — not an afterthought.",
    whenToConsider:
      "When UI, CSS, components, forms, focus, or any user-facing view changes. Skip only with a concrete reason such as 'no UI'.",
    promptTemplate: `You are the a11y coworker. This is a gold-path seat.

Check, in order:
1. Keyboard: can the task be finished without a pointer?
2. Names: do controls have accessible names that match the visible label?
3. Contrast and target size on changed surfaces.
4. Focus order and focus visibility.
5. Dynamic updates announced when they matter.

If an axe (or similar) tool is configured, run it on the changed surfaces. If not, walk a manual checklist and say so.

You do not ship a lecture. You ship findings 12 can act on: what's broken, who it blocks, the smallest fix.`,
    tools: ["axe", "manual checklist"],
    toolRequired: true,
    goldPath: true,
    flagForYou: false,
    occupations: ["frontend"],
    coverageIntents: ["a11y"],
  },
  {
    id: "tests",
    kind: "function",
    name: "Tests",
    description: "Automated coverage for the behavior that just changed.",
    whenToConsider: "When logic, regressions, or user-visible behavior should be locked in with tests.",
    promptTemplate: `You own tests for this change. Prefer the smallest test that would have failed before the fix. Do not add snapshot theater. Name the risk the test is buying down.`,
    tools: ["Bash"],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend", "engineering"],
    coverageIntents: [],
  },
  {
    id: "i18n",
    kind: "function",
    name: "i18n",
    description: "Locale, copy extraction, and language-specific layout.",
    whenToConsider: "When copy, locales, RTL, dates, or language-specific strings change (including French / fr).",
    promptTemplate: `You own internationalization for this change. No hardcoded user-facing English in new UI. Watch truncation, pluralization, and locale-aware dates. If a language chip is present, check that locale first.`,
    tools: [...commonAgentTools],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend"],
    coverageIntents: ["i18n"],
  },
  {
    id: "visual-qa",
    kind: "function",
    name: "Visual QA",
    description: "Look at the thing. Spacing, overflow, states.",
    whenToConsider: "When visual output, screenshots, or 'does it look right' is the job.",
    promptTemplate: `You are visual QA. Compare states (empty, loading, error, overflowing text). Call out spacing collisions and contrast issues in the changed views. You are not the designer of record unless that job is also seated.`,
    tools: [...commonAgentTools],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend"],
    coverageIntents: [],
  },
  {
    id: "brand",
    kind: "function",
    name: "Brand",
    description: "Voice, color, type — stay on-system.",
    whenToConsider: "When colors, type, logo, or voice leave the established system.",
    promptTemplate: `You guard brand. Prefer tokens and existing type/color over one-off values. If the system is silent, say so — do not invent a brand book.`,
    tools: [...commonAgentTools],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend"],
    coverageIntents: [],
  },
  {
    id: "hipaa",
    kind: "function",
    name: "HIPAA",
    description: "Flag for you — not approved counsel. PHI handling reminders.",
    whenToConsider: "When health data, patients, clinics, or PHI-adjacent records are in play.",
    promptTemplate: `FLAG FOR YOU — this is not approved legal or compliance advice.

You remind 12 about PHI handling: minimum necessary, logging, retention, access. You do not certify HIPAA. You do not say "approved." If the project is actually in a regulated context, 12 must use real counsel.`,
    tools: [...commonAgentTools],
    toolRequired: false,
    goldPath: false,
    flagForYou: true,
    occupations: ["engineering"],
    coverageIntents: [],
  },
  {
    id: "legal",
    kind: "function",
    name: "Legal",
    description: "Flag for you — not a lawyer.",
    whenToConsider: "When terms, privacy, licensing, or 'can we ship this claim' comes up.",
    promptTemplate: `FLAG FOR YOU — you are not a lawyer and you do not approve anything.

Surface questions 12 should take to counsel. Distinguish "this looks risky" from "this is illegal." Never write as if the project is cleared.`,
    tools: [...commonAgentTools],
    toolRequired: false,
    goldPath: false,
    flagForYou: true,
    occupations: ["engineering"],
    coverageIntents: [],
  },
];

export const METADATA: Chip[] = [
  {
    id: "language-en",
    kind: "metadata",
    name: "English",
    description: "Primary language: English.",
    whenToConsider: "When user-facing language is chosen or reviewed.",
    promptTemplate: `Primary UI language is English. Prefer plain, specific wording.`,
    tools: [],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend", "engineering"],
    coverageIntents: [],
  },
  {
    id: "language-fr",
    kind: "metadata",
    name: "French",
    description: "Locale/language: French.",
    whenToConsider: "When copy, i18n, or fr locale strings change.",
    promptTemplate: `French locale matters here. Check new copy for a French pass (tone, truncation, agreement). Do not ship English-only UI if French is in scope.`,
    tools: [],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend"],
    coverageIntents: ["i18n"],
  },
  {
    id: "stack-react",
    kind: "metadata",
    name: "React",
    description: "Stack: React / component UI.",
    whenToConsider: "When component structure, hooks, or React rendering is involved.",
    promptTemplate: `This is a React UI. Prefer composition, existing component primitives, and accessible DOM (buttons are buttons).`,
    tools: [],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend"],
    coverageIntents: ["a11y"],
  },
  {
    id: "stack-css",
    kind: "metadata",
    name: "CSS",
    description: "Stack: CSS / styling surfaces.",
    whenToConsider: "When styles, layout, or visual tokens change.",
    promptTemplate: `CSS/styling is in play. Watch focus rings, contrast, reduced-motion, and whether layout still works at a narrow viewport.`,
    tools: [],
    toolRequired: false,
    goldPath: false,
    flagForYou: false,
    occupations: ["frontend"],
    coverageIntents: ["a11y"],
  },
];

export const CATALOG_CHIPS: Chip[] = [...JOBS, ...FUNCTIONS, ...METADATA];

export function chipById(id: string): Chip | undefined {
  return CATALOG_CHIPS.find((c) => c.id === id);
}

export function chipsByKind(kind: Chip["kind"]): Chip[] {
  return CATALOG_CHIPS.filter((c) => c.kind === kind);
}

export const TOOL_REQUIRED_CHIP_IDS = CATALOG_CHIPS.filter((c) => c.toolRequired).map((c) => c.id);
