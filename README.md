# Table

The editor of record for a **Claude Code** project harness.

Agentic work needs config. Lay users can’t see it. Table is the picture of a round table — you at 12 o’clock, hired seats around it — and **the picture is how you manage the harness**. It writes files into the user’s git repo. Analytics tell you if the picture is real.

This is a **standalone product**. It is not the recipe/chef app.

## v1 wedge

- Runtime: Claude Code only. Teammates are real subagents. Claude.ai compile is out.
- Occupation: frontend / engineering (a11y, QA, design, i18n). Catalog can grow.
- Auth: none. Local folder. One user, one repo.

Pass/fail: a user who never opens `CLAUDE.md` sits an **a11y** coworker, asks for a normal UI change, and either a11y is considered or the UI shows **skipped — no UI** so they can mark it wrong.

## What it writes (into the *user’s* repo)

| Path | Role |
|---|---|
| `.table/harness.json` | Source of truth |
| `.table/runs.jsonl` | Append-only runtime events |
| `CLAUDE.md` | Generated Table block (manager brief + roster pointer) |
| `.claude/agents/*.md` | One custom agent per seated/bench coworker |
| `.claude/skills/table-roster/` | Always-on roster cards |
| `.claude/hooks/table-*.mjs` | Locked consider/skip protocol + trailer parse |

12’s prompt is the **manager brief only**. Consider/skip is platform text in the Skill + `UserPromptSubmit` hook. Do not let users edit the protocol.

## Repo layout

```
apps/web          Vite + React Team canvas
apps/cli          table init | open | compile | status
packages/schema   harness.json Zod schema, health, analytics
packages/catalog  jobs / functions / metadata + interview
packages/compiler harness → CLAUDE.md, agents, skill, hooks
fixtures/sample   12 + a11y + QA golden harness
fixtures/demo-frontend  fake Claude Code project to open
```

## Commands

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm dev          # API on :4780 + canvas on :5173, opens the demo repo
```

Or against a real project:

```bash
pnpm table init /path/to/repo
pnpm table compile /path/to/repo
pnpm table status /path/to/repo
pnpm table open /path/to/repo
```

## Object model (harness.json)

- `manager` (seat 12): title, brief (done / decide-vs-delegate / conflict / voice / non-negotiables)
- `seats[]`: job chip + function chips + metadata chips, `whenToConsider`, weight, tools, template or forked prompt
- `permissions.canTouch`
- `done` checklist ids bound to chips (a11y → axe)
- `baselineAt` / `seatsActivatedAt` for before/after coverage
- `catalogVersion`

Chips are composition. HIPAA is a function chip on Security, labeled **flag for you**, never “approved.”

## Runtime protocol (locked)

On every user prompt the hook injects manager brief + roster cards + rules:

1. Classify smalltalk vs work. Smalltalk → 12 only.
2. Work → match roster (seated, then bench). Skip allowed with a one-line reason.
3. Spawn matching custom agents and/or ad-hoc ghosts. Cap roster spawns at 3.
4. Answer as 12. End work replies with:

```text
<!--table:consult
class:work
a11y:skipped:no UI
qa:used
-->
```

Missing trailer on a work prompt → **protocol miss** (the “12 didn’t look” signal). Ghosts are not persisted.

## Setup health (on the table)

Draft / Unproven / Working / Decorative / Gaps — computed from brief completeness, `whenToConsider`, tool-required chips, frontend-without-a11y, protocol files, and (after ~10 work prompts) dead seats, hyperactive seats, skip-marked-wrong.

## Analytics (honest)

North star: **reminder rate down**; **coverage when it should fire up** (UI-ish prompt → a11y considered). Baseline = after install, before seats activated, vs after. Never lead with tokens, speed, or LLM-as-judge.

v1 coverage heuristic: path/intent keywords (`tsx`/`css`/`ui` → a11y; copy/i18n/fr → i18n).

## Catalog

Dozens of **jobs** (Designer through SRE, PM, Support, Data, …) and **functions** (a11y, tests, auth, performance, GDPR, …), plus language/stack metadata. One seat = one job + N functions + metadata.

Default prompts are **stubs** (`STUB PROMPT — replace later`) except a handful of flagged templates (a11y, HIPAA/Legal/GDPR/SOC2/PCI/licenses). Fork a prompt on the seat to make it real. Compliance chips stay **flag for you**, never “approved.”

## Out of v1

Claude.ai compile, fake compliance, prompt playground as home, always-run-all-seats, Mixpanel vanity scores, shared/team 12.
