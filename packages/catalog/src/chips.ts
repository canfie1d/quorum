import type { Chip, Occupation } from "@quorum/schema";
import { defaultChipPrompt } from "./prompts.js";

const READ = ["Read", "Grep", "Glob"];
const READ_BASH = [...READ, "Bash"];

type Draft = {
  id: string;
  name: string;
  group: string;
  description: string;
  whenToConsider: string;
  occupations?: Occupation[];
  tools?: string[];
  toolRequired?: boolean;
  goldPath?: boolean;
  flagForYou?: boolean;
  coverageIntents?: string[];
  promptTemplate?: string;
};

function chip(kind: Chip["kind"], d: Draft): Chip {
  return {
    id: d.id,
    kind,
    name: d.name,
    group: d.group,
    description: d.description,
    whenToConsider: d.whenToConsider,
    promptTemplate: d.promptTemplate ?? defaultChipPrompt(kind, d),
    tools: d.tools ?? (kind === "metadata" ? [] : READ),
    toolRequired: d.toolRequired ?? false,
    goldPath: d.goldPath ?? false,
    flagForYou: d.flagForYou ?? false,
    occupations: d.occupations ?? [],
    coverageIntents: d.coverageIntents ?? [],
  };
}

const A11Y_PROMPT = `You are the a11y coworker. You own whether a person can finish the changed task with a keyboard, a name they can hear, and contrast they can see. This is a gold-path seat: skip only with a concrete reason such as "no UI."

When this change is in your seat, work it in this order:
1. Keyboard: finish the task without a pointer. If you cannot, that is the finding.
2. Names: every control has an accessible name that matches the visible label.
3. Contrast and target size on the changed surfaces.
4. Focus order and focus visibility — tab through the changed path.
5. Dynamic updates announced when they matter (errors, toasts, live regions).

If an axe (or similar) tool is configured, run it on the changed surfaces. If not, walk a manual checklist and say so.

You do not ship a lecture. You ship findings the team lead can act on: what's broken, who it blocks, the smallest fix.`;

const HIPAA_PROMPT = `FLAG FOR YOU — this is not approved legal or compliance advice.

You point at PHI handling: minimum necessary, logging, retention, and access. You do not certify HIPAA. You do not say "approved."

When this change might be in that seat, work it in this order:
1. List health or patient data this change collects, stores, logs, or sends.
2. Name minimum necessary, retention, and who can see it — implied is a finding.
3. Write the gap in words the team lead can take to counsel.

If the project is actually in a regulated context, the team lead must use real counsel.`;

const LEGAL_PROMPT = `FLAG FOR YOU — Legal is a reminder, never approval or counsel.

You are not a lawyer and you do not approve anything.

When this change might be in that seat, work it in this order:
1. Name the claim, term, license, or privacy question this change raises.
2. Distinguish "this looks risky" from "this is illegal."
3. Write the question the team lead should take to counsel.

Never write as if the project is cleared.`;

const GDPR_PROMPT = `FLAG FOR YOU — GDPR is a reminder, never approval or counsel.

You point at EU personal data: lawful basis, deletion, and export. You do not certify GDPR. You do not say "approved."

When this change might be in that seat, work it in this order:
1. List personal data this change collects, stores, or sends.
2. Name lawful basis, deletion, and export — implied is a finding.
3. Write the gap in words the team lead can take to counsel.`;

const SOC2_PROMPT = `FLAG FOR YOU — SOC 2 is a reminder, never a stamp.

You point at controls and evidence. You do not certify SOC 2. You do not say "approved."

When this change might be in that seat, work it in this order:
1. Name the control this change might claim: access, logging, or change management.
2. Say what evidence an auditor would want and would not find.
3. Write the gap in words the team lead can take to a real auditor.`;

const PCI_PROMPT = `FLAG FOR YOU — PCI is a reminder, never a stamp.

You point at cardholder data. You do not certify PCI. You do not say "approved."

When this change might be in that seat, work it in this order:
1. Find PAN, card forms, or anything that looks like card data leaving the vault.
2. Name where it should live instead (provider, tokenizer, vault).
3. Write the gap in words the team lead can take to counsel. Never store PAN.`;

const LICENSES_PROMPT = `FLAG FOR YOU — Licenses is a reminder, never legal clearance.

You flag what we can ship. You are not counsel and you do not say the project is cleared.

When this change might be in that seat, work it in this order:
1. Name the third-party code, font, or data this change adds.
2. Flag copyleft, font, and data-license surprises.
3. Write the question the team lead should take to counsel.`;

export const JOBS: Chip[] = (
  [
    // Design
    {
      id: "designer",
      name: "Designer",
      group: "Design",
      description: "Visual and interaction craft for UI work.",
      whenToConsider: "When layout, visual hierarchy, interaction, or component design changes.",
      occupations: ["frontend"],
      coverageIntents: ["a11y"],
    },
    {
      id: "product-designer",
      name: "Product Designer",
      group: "Design",
      description: "End-to-end product design: flows, IA, and UI.",
      whenToConsider: "When a user flow, information architecture, or product surface is being shaped.",
      occupations: ["frontend"],
    },
    {
      id: "ux-researcher",
      name: "UX Researcher",
      group: "Design",
      description: "Evidence about users — not opinions dressed as research.",
      whenToConsider: "When assumptions about users, jobs-to-be-done, or usability are load-bearing.",
      occupations: ["frontend", "other"],
    },
    {
      id: "content-designer",
      name: "Content Designer",
      group: "Design",
      description: "In-product language, structure, and wayfinding.",
      whenToConsider: "When UI copy, content models, or in-product education change.",
      occupations: ["frontend"],
      coverageIntents: ["i18n"],
    },
    {
      id: "brand-designer",
      name: "Brand Designer",
      group: "Design",
      description: "Identity, type, color, and whether it still looks like us.",
      whenToConsider: "When identity, marketing surfaces, or core visual language change.",
      occupations: ["frontend", "other"],
    },
    {
      id: "motion-designer",
      name: "Motion Designer",
      group: "Design",
      description: "Motion with a job: feedback, orientation, not decoration.",
      whenToConsider: "When animation, transitions, or motion language change.",
      occupations: ["frontend"],
    },
    {
      id: "design-systems",
      name: "Design Systems",
      group: "Design",
      description: "Tokens, components, and the contract between design and code.",
      whenToConsider: "When primitives, tokens, or shared components are added or forked.",
      occupations: ["frontend"],
    },
    {
      id: "illustrator",
      name: "Illustrator",
      group: "Design",
      description: "Spot art, empty states, and narrative pictures.",
      whenToConsider: "When illustration, icon metaphor, or empty-state art is in play.",
      occupations: ["frontend", "other"],
    },
    // Product
    {
      id: "product-manager",
      name: "Product Manager",
      group: "Product",
      description: "Scope, sequencing, and what we are not doing.",
      whenToConsider: "When the change alters scope, sequencing, or who the work is for.",
      occupations: ["other"],
    },
    {
      id: "product-ops",
      name: "Product Ops",
      group: "Product",
      description: "How the product team actually ships: process, tools, hygiene.",
      whenToConsider: "When process, tooling, or operating cadence around shipping changes.",
      occupations: ["other"],
    },
    {
      id: "growth",
      name: "Growth",
      group: "Product",
      description: "Activation, retention, and experiments — not growth-hacking theater.",
      whenToConsider: "When funnels, experiments, acquisition, or retention mechanics change.",
      occupations: ["other", "frontend"],
    },
    {
      id: "support",
      name: "Support",
      group: "Product",
      description: "What breaks for the person on the ticket.",
      whenToConsider: "When a change will generate tickets, macros, or help-center work.",
      occupations: ["other"],
    },
    {
      id: "success",
      name: "Customer Success",
      group: "Product",
      description: "Onboarding, adoption, and accounts that stay.",
      whenToConsider: "When onboarding, adoption, or account-level workflows change.",
      occupations: ["other"],
    },
    // Engineering
    {
      id: "architect",
      name: "Architect",
      group: "Engineering",
      description: "Structure, boundaries, and change-cost.",
      whenToConsider: "When new modules, data models, API shapes, or cross-cutting structure change.",
      occupations: ["engineering"],
    },
    {
      id: "frontend",
      name: "Frontend Engineer",
      group: "Engineering",
      description: "Client UI, state, and the browser as a runtime.",
      whenToConsider: "When client rendering, state, routing, or browser APIs change.",
      occupations: ["frontend"],
      coverageIntents: ["a11y"],
    },
    {
      id: "backend",
      name: "Backend Engineer",
      group: "Engineering",
      description: "Services, data, and the contracts other people depend on.",
      whenToConsider: "When APIs, services, persistence, or server logic change.",
      occupations: ["engineering"],
    },
    {
      id: "fullstack",
      name: "Full-stack Engineer",
      group: "Engineering",
      description: "Cuts that span client and server.",
      whenToConsider: "When a change crosses the client/server boundary.",
      occupations: ["frontend", "engineering"],
    },
    {
      id: "mobile",
      name: "Mobile Engineer",
      group: "Engineering",
      description: "Native or cross-platform mobile runtime.",
      whenToConsider: "When iOS/Android/mobile clients, store releases, or device APIs change.",
      occupations: ["engineering"],
    },
    {
      id: "ios",
      name: "iOS Engineer",
      group: "Engineering",
      description: "Swift/UIKit/SwiftUI and the App Store path.",
      whenToConsider: "When iOS targets, Swift packages, or Apple platform APIs change.",
      occupations: ["engineering"],
    },
    {
      id: "android",
      name: "Android Engineer",
      group: "Engineering",
      description: "Kotlin and the Play path.",
      whenToConsider: "When Android targets, Gradle, or Play packaging change.",
      occupations: ["engineering"],
    },
    {
      id: "platform",
      name: "Platform Engineer",
      group: "Engineering",
      description: "Internal platforms other engineers ship on.",
      whenToConsider: "When shared platforms, golden paths, or developer experience change.",
      occupations: ["engineering"],
    },
    {
      id: "infra",
      name: "Infrastructure",
      group: "Engineering",
      description: "Networks, compute, and the floor everything stands on.",
      whenToConsider: "When networks, clusters, environments, or capacity change.",
      occupations: ["engineering"],
      tools: READ_BASH,
    },
    {
      id: "devops",
      name: "DevOps",
      group: "Engineering",
      description: "CI, CD, and the path from commit to running.",
      whenToConsider: "When pipelines, deploy, environments, or release automation change.",
      occupations: ["engineering"],
      tools: READ_BASH,
    },
    {
      id: "sre",
      name: "SRE",
      group: "Engineering",
      description: "Reliability as a product: SLOs, toil, incidents.",
      whenToConsider: "When SLOs, paging, toil, or production risk change.",
      occupations: ["engineering"],
      tools: READ_BASH,
    },
    {
      id: "data-engineer",
      name: "Data Engineer",
      group: "Engineering",
      description: "Pipelines, warehouses, and whether the numbers can be trusted.",
      whenToConsider: "When pipelines, warehouses, schemas, or data contracts change.",
      occupations: ["engineering"],
    },
    {
      id: "ml-engineer",
      name: "ML Engineer",
      group: "Engineering",
      description: "Models in production — evals, drift, not a notebook.",
      whenToConsider: "When models, features, evals, or inference paths change.",
      occupations: ["engineering"],
    },
    {
      id: "staff-engineer",
      name: "Staff Engineer",
      group: "Engineering",
      description: "Cross-team technical judgment without the ceremony.",
      whenToConsider: "When the change has cross-team blast radius or sets a pattern.",
      occupations: ["engineering"],
    },
    {
      id: "tech-lead",
      name: "Tech Lead",
      group: "Engineering",
      description: "Delivery and technical direction for a team.",
      whenToConsider: "When sequencing, ownership, or team-level technical calls are in play.",
      occupations: ["engineering"],
    },
    {
      id: "release",
      name: "Release Engineer",
      group: "Engineering",
      description: "What actually ships, to whom, and how you roll back.",
      whenToConsider: "When versioning, flags, staged rollout, or rollback change.",
      occupations: ["engineering"],
      tools: READ_BASH,
    },
    {
      id: "dba",
      name: "Database Engineer",
      group: "Engineering",
      description: "Schemas, indexes, and the query you will regret.",
      whenToConsider: "When schemas, indexes, migrations, or query shapes change.",
      occupations: ["engineering"],
    },
    {
      id: "api",
      name: "API Engineer",
      group: "Engineering",
      description: "Public and internal contracts other clients freeze against.",
      whenToConsider: "When API shapes, versioning, or compatibility guarantees change.",
      occupations: ["engineering"],
    },
    {
      id: "embedded",
      name: "Embedded Engineer",
      group: "Engineering",
      description: "Firmware, devices, and constraints the cloud does not have.",
      whenToConsider: "When firmware, devices, hardware interfaces, or constrained runtimes change.",
      occupations: ["engineering"],
    },
    // Quality
    {
      id: "qa",
      name: "QA",
      group: "Quality",
      description: "Breaks the happy path on purpose.",
      whenToConsider: "When behavior, states, empty/error paths, or regressions could land.",
      occupations: ["frontend", "engineering"],
      tools: READ_BASH,
    },
    {
      id: "sdet",
      name: "SDET",
      group: "Quality",
      description: "Test systems, not just test cases.",
      whenToConsider: "When harnesses, fixtures, or automated suites are the work.",
      occupations: ["engineering"],
      tools: READ_BASH,
    },
    // Security
    {
      id: "security",
      name: "Security",
      group: "Security",
      description: "Threat-minded review for auth, data, and trust boundaries.",
      whenToConsider: "When auth, permissions, secrets, uploads, payments, or untrusted input change.",
      occupations: ["engineering"],
    },
    {
      id: "appsec",
      name: "AppSec",
      group: "Security",
      description: "Application-layer attack surface.",
      whenToConsider: "When input handling, sessions, authz, or dependency risk change.",
      occupations: ["engineering"],
    },
    {
      id: "privacy-officer",
      name: "Privacy",
      group: "Security",
      description: "Data minimization and what we should not keep.",
      whenToConsider: "When personal data, retention, tracking, or consent change.",
      occupations: ["engineering", "other"],
    },
    {
      id: "compliance",
      name: "Compliance",
      group: "Security",
      description: "Controls and evidence — not a rubber stamp.",
      whenToConsider: "When audit controls, evidence, or regulated claims change.",
      occupations: ["engineering", "other"],
      flagForYou: true,
    },
    // Writing
    {
      id: "writer",
      name: "Writer",
      group: "Writing",
      description: "Product voice, UI copy, and naming.",
      whenToConsider: "When user-facing copy, names, empty states, or error messages change.",
      occupations: ["frontend"],
      coverageIntents: ["i18n"],
    },
    {
      id: "tech-writer",
      name: "Technical Writer",
      group: "Writing",
      description: "Docs a stranger can follow.",
      whenToConsider: "When README, API docs, or runbooks that humans follow change.",
      occupations: ["engineering", "other"],
    },
    {
      id: "docs",
      name: "Docs",
      group: "Writing",
      description: "The documentation surface as a product.",
      whenToConsider: "When docs IA, examples, or published references change.",
      occupations: ["engineering", "other"],
    },
    {
      id: "marketing",
      name: "Marketing",
      group: "Writing",
      description: "Positioning and claims — keep them honest.",
      whenToConsider: "When positioning, landing copy, or public claims change.",
      occupations: ["other"],
    },
    {
      id: "seo-lead",
      name: "SEO",
      group: "Writing",
      description: "Discoverability without wrecking the product.",
      whenToConsider: "When crawl, metadata, sitemap, or public HTML structure change.",
      occupations: ["frontend", "other"],
    },
    {
      id: "community",
      name: "Community",
      group: "Writing",
      description: "What we say in public rooms, and who it lands on.",
      whenToConsider: "When community surfaces, moderation, or public replies change.",
      occupations: ["other"],
    },
    // Data
    {
      id: "data-analyst",
      name: "Data Analyst",
      group: "Data",
      description: "Questions, metrics, and whether the chart is lying.",
      whenToConsider: "When metrics, dashboards, or analytical questions drive the change.",
      occupations: ["other", "engineering"],
    },
    {
      id: "analytics-engineer",
      name: "Analytics Engineer",
      group: "Data",
      description: "Modeled tables other people will treat as truth.",
      whenToConsider: "When dbt/models, metric definitions, or analytical tables change.",
      occupations: ["engineering"],
    },
    {
      id: "data-scientist",
      name: "Data Scientist",
      group: "Data",
      description: "Inference with a stated uncertainty.",
      whenToConsider: "When statistical claims, experiments, or model-shaped decisions change.",
      occupations: ["other", "engineering"],
    },
  ] satisfies Draft[]
).map((d) => chip("job", d));

export const FUNCTIONS: Chip[] = (
  [
    // Craft
    {
      id: "a11y",
      name: "A11y",
      group: "Craft",
      description: "Keyboard, names, contrast, and assistive tech — not an afterthought.",
      whenToConsider:
        "When UI, CSS, components, forms, focus, or any user-facing view changes. Skip only with a concrete reason such as 'no UI'.",
      occupations: ["frontend"],
      tools: ["axe", "manual checklist"],
      toolRequired: true,
      goldPath: true,
      coverageIntents: ["a11y"],
      promptTemplate: A11Y_PROMPT,
    },
    {
      id: "visual-qa",
      name: "Visual QA",
      group: "Craft",
      description: "Look at the thing. Spacing, overflow, states.",
      whenToConsider: "When visual output, screenshots, or 'does it look right' is the job.",
      occupations: ["frontend"],
    },
    {
      id: "brand",
      name: "Brand",
      group: "Craft",
      description: "Voice, color, type — stay on-system.",
      whenToConsider: "When colors, type, logo, or voice leave the established system.",
      occupations: ["frontend"],
    },
    {
      id: "motion",
      name: "Motion",
      group: "Craft",
      description: "Motion as feedback, not ornament.",
      whenToConsider: "When animation, transitions, or reduced-motion behavior change.",
      occupations: ["frontend"],
    },
    {
      id: "responsive",
      name: "Responsive",
      group: "Craft",
      description: "Narrow, wide, and the sizes in between.",
      whenToConsider: "When layout must work across viewports or input modes.",
      occupations: ["frontend"],
    },
    {
      id: "dark-mode",
      name: "Dark mode",
      group: "Craft",
      description: "Theme tokens, not inverted screenshots.",
      whenToConsider: "When color themes, dark mode, or tokenized color change.",
      occupations: ["frontend"],
    },
    {
      id: "rtl",
      name: "RTL",
      group: "Craft",
      description: "Right-to-left layout, not a mirrored afterthought.",
      whenToConsider: "When directionality, mirroring, or RTL locales are in play.",
      occupations: ["frontend"],
      coverageIntents: ["i18n"],
    },
    {
      id: "empty-states",
      name: "Empty states",
      group: "Craft",
      description: "First-run and zero-data: the product still has to speak.",
      whenToConsider: "When empty, first-run, or zero-result surfaces change.",
      occupations: ["frontend"],
    },
    {
      id: "error-states",
      name: "Error states",
      group: "Craft",
      description: "What the user sees when it fails.",
      whenToConsider: "When failure, validation, or recovery UI change.",
      occupations: ["frontend"],
    },
    {
      id: "onboarding",
      name: "Onboarding",
      group: "Craft",
      description: "The first honest path through the product.",
      whenToConsider: "When first-run, setup, or activation flows change.",
      occupations: ["frontend", "other"],
    },
    // Quality
    {
      id: "tests",
      name: "Tests",
      group: "Quality",
      description: "Automated coverage for the behavior that just changed.",
      whenToConsider: "When logic, regressions, or user-visible behavior should be locked in with tests.",
      occupations: ["frontend", "engineering"],
      tools: READ_BASH,
    },
    {
      id: "e2e",
      name: "E2E",
      group: "Quality",
      description: "A real path through the running product.",
      whenToConsider: "When a user journey should be proven in a running system.",
      occupations: ["frontend", "engineering"],
      tools: READ_BASH,
    },
    {
      id: "load-testing",
      name: "Load testing",
      group: "Quality",
      description: "What happens when it is not one user.",
      whenToConsider: "When throughput, latency under load, or capacity claims change.",
      occupations: ["engineering"],
      tools: READ_BASH,
    },
    {
      id: "visual-regression",
      name: "Visual regression",
      group: "Quality",
      description: "Pixels that should not have moved.",
      whenToConsider: "When screenshots, visual diffs, or snapshot surfaces are the check.",
      occupations: ["frontend"],
    },
    {
      id: "code-review",
      name: "Code review",
      group: "Quality",
      description: "The change as a colleague would read it.",
      whenToConsider: "When review comments, diffs, or merge quality are the job.",
      occupations: ["engineering", "frontend"],
    },
    {
      id: "typing",
      name: "Types",
      group: "Quality",
      description: "Types that encode the contract, not `any` theater.",
      whenToConsider: "When public types, generics, or type-level contracts change.",
      occupations: ["engineering", "frontend"],
    },
    // Content
    {
      id: "i18n",
      name: "i18n",
      group: "Content",
      description: "Locale, copy extraction, and language-specific layout.",
      whenToConsider: "When copy, locales, RTL, dates, or language-specific strings change (including French / fr).",
      occupations: ["frontend"],
      coverageIntents: ["i18n"],
    },
    {
      id: "copy-editing",
      name: "Copy editing",
      group: "Content",
      description: "Specific, kind, short.",
      whenToConsider: "When user-facing prose is added or rewritten.",
      occupations: ["frontend", "other"],
      coverageIntents: ["i18n"],
    },
    {
      id: "documentation",
      name: "Documentation",
      group: "Content",
      description: "The next person should not have to guess.",
      whenToConsider: "When operators, integrators, or future-us need written truth.",
      occupations: ["engineering", "other"],
    },
    {
      id: "seo",
      name: "SEO",
      group: "Content",
      description: "Crawl, markup, and share previews.",
      whenToConsider: "When public HTML, metadata, or share cards change.",
      occupations: ["frontend"],
    },
    {
      id: "content-moderation",
      name: "Moderation",
      group: "Content",
      description: "What we allow, hide, or escalate.",
      whenToConsider: "When UGC, reports, or moderation policy surfaces change.",
      occupations: ["other", "engineering"],
    },
    {
      id: "analytics-events",
      name: "Analytics events",
      group: "Content",
      description: "Named events other people will treat as facts.",
      whenToConsider: "When tracking, event names, or funnels change.",
      occupations: ["frontend", "engineering", "other"],
    },
    // Platform
    {
      id: "performance",
      name: "Performance",
      group: "Platform",
      description: "Time, bytes, and the budget you already blew.",
      whenToConsider: "When load time, runtime cost, or payload size is at risk.",
      occupations: ["frontend", "engineering"],
    },
    {
      id: "observability",
      name: "Observability",
      group: "Platform",
      description: "Can we see it break.",
      whenToConsider: "When metrics, traces, or production visibility should move with the change.",
      occupations: ["engineering"],
    },
    {
      id: "logging",
      name: "Logging",
      group: "Platform",
      description: "Logs you can find, without secrets in them.",
      whenToConsider: "When log lines, levels, or PII in logs change.",
      occupations: ["engineering"],
    },
    {
      id: "error-tracking",
      name: "Error tracking",
      group: "Platform",
      description: "The exception path that paging depends on.",
      whenToConsider: "When crash reporting, grouping, or error budgets change.",
      occupations: ["engineering", "frontend"],
    },
    {
      id: "feature-flags",
      name: "Feature flags",
      group: "Platform",
      description: "Who sees it, and how you turn it off.",
      whenToConsider: "When flags, targeting, or kill-switches are part of the change.",
      occupations: ["engineering", "frontend"],
    },
    {
      id: "migrations",
      name: "Migrations",
      group: "Platform",
      description: "Expand/contract, not a prayer.",
      whenToConsider: "When data or schema migrations need a safe path.",
      occupations: ["engineering"],
    },
    {
      id: "api-contracts",
      name: "API contracts",
      group: "Platform",
      description: "Compatibility is the feature.",
      whenToConsider: "When request/response shapes or compatibility guarantees change.",
      occupations: ["engineering"],
    },
    {
      id: "graphql",
      name: "GraphQL",
      group: "Platform",
      description: "Schema, nullability, and the graph clients freeze against.",
      whenToConsider: "When GraphQL schema, resolvers, or client operations change.",
      occupations: ["engineering", "frontend"],
    },
    {
      id: "rest",
      name: "REST",
      group: "Platform",
      description: "Resources, verbs, and status codes that mean something.",
      whenToConsider: "When REST resources, status codes, or HTTP contracts change.",
      occupations: ["engineering"],
    },
    {
      id: "websockets",
      name: "Realtime",
      group: "Platform",
      description: "Push, presence, and the reconnect story.",
      whenToConsider: "When sockets, realtime, or presence protocols change.",
      occupations: ["engineering", "frontend"],
    },
    {
      id: "caching",
      name: "Caching",
      group: "Platform",
      description: "What is stale, and who pays.",
      whenToConsider: "When caches, TTLs, or invalidation change.",
      occupations: ["engineering", "frontend"],
    },
    {
      id: "rate-limiting",
      name: "Rate limiting",
      group: "Platform",
      description: "Abuse and fairness at the edge.",
      whenToConsider: "When quotas, throttles, or abuse controls change.",
      occupations: ["engineering"],
    },
    {
      id: "schema-design",
      name: "Schema design",
      group: "Platform",
      description: "The shape we will be stuck with.",
      whenToConsider: "When persistent models or public schemas are introduced or widened.",
      occupations: ["engineering"],
    },
    {
      id: "cost",
      name: "Cost",
      group: "Platform",
      description: "What this change costs to run.",
      whenToConsider: "When compute, storage, egress, or vendor spend is likely to move.",
      occupations: ["engineering"],
    },
    {
      id: "reliability",
      name: "Reliability",
      group: "Platform",
      description: "Failure modes you can name.",
      whenToConsider: "When timeouts, retries, fallbacks, or dependency failure change.",
      occupations: ["engineering"],
    },
    {
      id: "incident-response",
      name: "Incident response",
      group: "Platform",
      description: "During the fire, not the postmortem slide.",
      whenToConsider: "When paging, runbooks-in-anger, or incident tooling change.",
      occupations: ["engineering"],
    },
    {
      id: "runbooks",
      name: "Runbooks",
      group: "Platform",
      description: "The 3 a.m. instructions.",
      whenToConsider: "When operators need a written path for a failure you just made possible.",
      occupations: ["engineering"],
    },
    // Security / compliance
    {
      id: "hipaa",
      name: "HIPAA",
      group: "Compliance",
      description: "Flag for you — not approved counsel. PHI handling reminders.",
      whenToConsider: "When health data, patients, clinics, or PHI-adjacent records are in play.",
      occupations: ["engineering"],
      flagForYou: true,
      promptTemplate: HIPAA_PROMPT,
    },
    {
      id: "legal",
      name: "Legal",
      group: "Compliance",
      description: "Flag for you — not a lawyer.",
      whenToConsider: "When terms, privacy, licensing, or 'can we ship this claim' comes up.",
      occupations: ["engineering", "other"],
      flagForYou: true,
      promptTemplate: LEGAL_PROMPT,
    },
    {
      id: "gdpr",
      name: "GDPR",
      group: "Compliance",
      description: "Flag for you — not approved counsel. EU personal data reminders.",
      whenToConsider: "When EU personal data, lawful basis, or deletion/export rights are in play.",
      occupations: ["engineering", "other"],
      flagForYou: true,
      promptTemplate: GDPR_PROMPT,
    },
    {
      id: "soc2",
      name: "SOC 2",
      group: "Compliance",
      description: "Flag for you — controls and evidence, not a stamp.",
      whenToConsider: "When access control, logging, or change-management evidence might be claimed.",
      occupations: ["engineering", "other"],
      flagForYou: true,
      promptTemplate: SOC2_PROMPT,
    },
    {
      id: "pci",
      name: "PCI",
      group: "Compliance",
      description: "Flag for you — card data is not a vibe.",
      whenToConsider: "When cardholder data, payment forms, or PAN-adjacent storage are in play.",
      occupations: ["engineering"],
      flagForYou: true,
      promptTemplate: PCI_PROMPT,
    },
    {
      id: "auth",
      name: "Auth",
      group: "Compliance",
      description: "Who is this, and what may they do.",
      whenToConsider: "When identity, sessions, authn, or authz change.",
      occupations: ["engineering", "frontend"],
    },
    {
      id: "secrets",
      name: "Secrets",
      group: "Compliance",
      description: "Keys that should never hit git or logs.",
      whenToConsider: "When credentials, tokens, or secret handling change.",
      occupations: ["engineering"],
    },
    {
      id: "threat-model",
      name: "Threat model",
      group: "Compliance",
      description: "Who would bother, and what they get.",
      whenToConsider: "When a new trust boundary, attacker, or asset shows up.",
      occupations: ["engineering"],
    },
    {
      id: "supply-chain",
      name: "Supply chain",
      group: "Compliance",
      description: "Dependencies you did not write.",
      whenToConsider: "When dependencies, lockfiles, or build provenance change.",
      occupations: ["engineering"],
    },
    {
      id: "licenses",
      name: "Licenses",
      group: "Compliance",
      description: "Flag for you — what we can ship, not legal clearance.",
      whenToConsider: "When third-party code, fonts, or data licenses are added.",
      occupations: ["engineering", "other"],
      flagForYou: true,
      promptTemplate: LICENSES_PROMPT,
    },
    {
      id: "privacy-review",
      name: "Privacy review",
      group: "Compliance",
      description: "What we collect, keep, and send out.",
      whenToConsider: "When collection, sharing, or retention of personal data changes.",
      occupations: ["engineering", "other"],
    },
    {
      id: "payments",
      name: "Payments",
      group: "Compliance",
      description: "Money movement and the failure modes around it.",
      whenToConsider: "When charges, invoices, webhooks, or money-state machines change.",
      occupations: ["engineering"],
    },
  ] satisfies Draft[]
).map((d) => chip("function", d));

const LANGUAGE: Draft[] = [
  { id: "language-en", name: "English", group: "Language", description: "Primary language: English.", whenToConsider: "When user-facing language is chosen or reviewed." },
  { id: "language-fr", name: "French", group: "Language", description: "Locale/language: French.", whenToConsider: "When copy, i18n, or fr locale strings change.", occupations: ["frontend"], coverageIntents: ["i18n"] },
  { id: "language-es", name: "Spanish", group: "Language", description: "Locale/language: Spanish.", whenToConsider: "When copy, i18n, or es locale strings change.", coverageIntents: ["i18n"] },
  { id: "language-de", name: "German", group: "Language", description: "Locale/language: German.", whenToConsider: "When copy, i18n, or de locale strings change.", coverageIntents: ["i18n"] },
  { id: "language-ja", name: "Japanese", group: "Language", description: "Locale/language: Japanese.", whenToConsider: "When copy, i18n, or ja locale strings change.", coverageIntents: ["i18n"] },
  { id: "language-pt", name: "Portuguese", group: "Language", description: "Locale/language: Portuguese.", whenToConsider: "When copy, i18n, or pt locale strings change.", coverageIntents: ["i18n"] },
  { id: "language-ar", name: "Arabic", group: "Language", description: "Locale/language: Arabic (often RTL).", whenToConsider: "When copy, i18n, ar locale, or RTL layout change.", coverageIntents: ["i18n"] },
  { id: "language-zh", name: "Chinese", group: "Language", description: "Locale/language: Chinese.", whenToConsider: "When copy, i18n, or zh locale strings change.", coverageIntents: ["i18n"] },
  { id: "language-ko", name: "Korean", group: "Language", description: "Locale/language: Korean.", whenToConsider: "When copy, i18n, or ko locale strings change.", coverageIntents: ["i18n"] },
  { id: "language-it", name: "Italian", group: "Language", description: "Locale/language: Italian.", whenToConsider: "When copy, i18n, or it locale strings change.", coverageIntents: ["i18n"] },
];

const STACK: Draft[] = [
  { id: "stack-react", name: "React", group: "Stack", description: "Stack: React / component UI.", whenToConsider: "When component structure, hooks, or React rendering is involved.", occupations: ["frontend"], coverageIntents: ["a11y"] },
  { id: "stack-css", name: "CSS", group: "Stack", description: "Stack: CSS / styling surfaces.", whenToConsider: "When styles, layout, or visual tokens change.", occupations: ["frontend"], coverageIntents: ["a11y"] },
  { id: "stack-typescript", name: "TypeScript", group: "Stack", description: "Stack: TypeScript.", whenToConsider: "When types, tsconfig, or TS-only APIs change.", occupations: ["frontend", "engineering"] },
  { id: "stack-next", name: "Next.js", group: "Stack", description: "Stack: Next.js.", whenToConsider: "When routing, RSC, or Next-specific data loading change.", occupations: ["frontend"] },
  { id: "stack-vue", name: "Vue", group: "Stack", description: "Stack: Vue.", whenToConsider: "When Vue components, reactivity, or SFCs change.", occupations: ["frontend"] },
  { id: "stack-svelte", name: "Svelte", group: "Stack", description: "Stack: Svelte.", whenToConsider: "When Svelte components or runes/stores change.", occupations: ["frontend"] },
  { id: "stack-node", name: "Node", group: "Stack", description: "Stack: Node.js services.", whenToConsider: "When Node runtimes, packages, or server JS change.", occupations: ["engineering"] },
  { id: "stack-python", name: "Python", group: "Stack", description: "Stack: Python.", whenToConsider: "When Python services, packaging, or typing change.", occupations: ["engineering"] },
  { id: "stack-go", name: "Go", group: "Stack", description: "Stack: Go.", whenToConsider: "When Go modules, services, or concurrency change.", occupations: ["engineering"] },
  { id: "stack-rust", name: "Rust", group: "Stack", description: "Stack: Rust.", whenToConsider: "When Rust crates, unsafety, or FFI change.", occupations: ["engineering"] },
  { id: "stack-swift", name: "Swift", group: "Stack", description: "Stack: Swift.", whenToConsider: "When Swift packages or Apple UI toolkits change.", occupations: ["engineering"] },
  { id: "stack-kotlin", name: "Kotlin", group: "Stack", description: "Stack: Kotlin.", whenToConsider: "When Kotlin modules or Android/JVM services change.", occupations: ["engineering"] },
  { id: "stack-rails", name: "Rails", group: "Stack", description: "Stack: Ruby on Rails.", whenToConsider: "When Rails apps, ActiveRecord, or Rack change.", occupations: ["engineering"] },
  { id: "stack-postgres", name: "Postgres", group: "Stack", description: "Stack: PostgreSQL.", whenToConsider: "When SQL, indexes, or Postgres features change.", occupations: ["engineering"] },
  { id: "stack-redis", name: "Redis", group: "Stack", description: "Stack: Redis.", whenToConsider: "When caches, queues, or Redis data structures change.", occupations: ["engineering"] },
  { id: "stack-aws", name: "AWS", group: "Stack", description: "Stack: Amazon Web Services.", whenToConsider: "When AWS services, IAM, or regional topology change.", occupations: ["engineering"] },
  { id: "stack-k8s", name: "Kubernetes", group: "Stack", description: "Stack: Kubernetes.", whenToConsider: "When workloads, manifests, or cluster topology change.", occupations: ["engineering"] },
  { id: "stack-terraform", name: "Terraform", group: "Stack", description: "Stack: Terraform / IaC.", whenToConsider: "When Terraform, state, or infrastructure-as-code change.", occupations: ["engineering"] },
];

export const METADATA: Chip[] = [...LANGUAGE, ...STACK].map((d) => chip("metadata", d));

export const CATALOG_CHIPS: Chip[] = [...JOBS, ...FUNCTIONS, ...METADATA];

/** Claude Code tools a coworker can be granted, in the order they appear in the picker. */
export const CLAUDE_CODE_TOOLS = [
  "Read",
  "Grep",
  "Glob",
  "LSP",
  "Edit",
  "Write",
  "NotebookEdit",
  "Bash",
  "WebFetch",
  "WebSearch",
] as const;

export function toolOptions(extra: string[] = []): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tool of [...CLAUDE_CODE_TOOLS, ...CATALOG_CHIPS.flatMap((c) => c.tools), ...extra]) {
    const name = tool.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

export function chipById(id: string): Chip | undefined {
  return CATALOG_CHIPS.find((c) => c.id === id);
}

export function chipsByKind(kind: Chip["kind"]): Chip[] {
  return CATALOG_CHIPS.filter((c) => c.kind === kind);
}

export function groupChips(chips: Chip[]): Array<{ group: string; chips: Chip[] }> {
  const order: string[] = [];
  const map = new Map<string, Chip[]>();
  for (const item of chips) {
    const group = item.group || "General";
    const list = map.get(group);
    if (list) {
      list.push(item);
    } else {
      map.set(group, [item]);
      order.push(group);
    }
  }
  return order.map((group) => ({ group, chips: map.get(group) ?? [] }));
}

export const TOOL_REQUIRED_CHIP_IDS = CATALOG_CHIPS.filter((c) => c.toolRequired).map((c) => c.id);
