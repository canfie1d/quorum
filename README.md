# Quorum

The editor of record for a **Claude Code** project harness.

Agentic work needs config. Lay users can’t see it. Quorum is the picture of a round table — you at the head, hired seats around it — and **the picture is how you manage the harness**. It writes files into the user’s git repo. Analytics tell you if the picture is real.

![Quorum: a product lead at the head, hired seats around the project](docs/quorum.png)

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
| `CLAUDE.md` | Generated Quorum block (team lead brief + roster pointer) |
| `.claude/agents/*.md` | One custom agent per coworker |
| `.claude/skills/table-roster/` | Always-on roster cards |
| `.claude/hooks/table-*.mjs` | Locked consider/skip protocol + trailer parse |

The team lead’s prompt is the **team lead brief only**. Consider/skip is platform text in the Skill + `UserPromptSubmit` hook. Do not let users edit the protocol.

## Repo layout

```
apps/web          Vite + React Team canvas
apps/cli          table init | open | compile | status
packages/schema   harness.json Zod schema, health, analytics
packages/catalog  jobs / functions / metadata + interview
packages/compiler harness → CLAUDE.md, agents, skill, hooks
fixtures/sample   team lead + a11y + QA golden harness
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

## Local Jev (open source)

The roster decider talks to any server that speaks TypeSafe's System One API (`POST /v1/systemone`). TypeSafe's Jev is closed weights. Quorum defaults to a local stand-in at `http://127.0.0.1:8000` — [jeff](https://github.com/logan-markewich/jeff) is the one that runs on a laptop (CPU / Apple MPS / CUDA):

```bash
git clone https://github.com/logan-markewich/jeff
cd jeff
uv sync --extra dev
uv run hf download knowledgator/gliformer-large-v1 --local-dir models/gliformer-large-v1
uv run jeff    # http://localhost:8000
```

Then enable it on the table:

```json
"jev": { "enabled": true }
```

No API key is required for a self-hosted server. Override the target with `jev.endpoint` / `jev.model` in `harness.json`, or `JEV_ENDPOINT` / `TYPESAFE_BASE_URL` / `JEV_MODEL`. Setting `TYPESAFE_API_KEY` still points at TypeSafe's hosted Jev. If the local server is down, the team lead matches the roster from the injected cards as before.

## Object model (harness.json)

- `manager`: title, brief (done / decide-vs-delegate / conflict / voice / non-negotiables)
- `seats[]`: job chip + function chips + metadata chips, `whenToConsider`, weight, tools, template or forked prompt
- `jev`: optional roster decider (`enabled`, floors, `endpoint`, `model`)
- `permissions.canTouch`
- `done` checklist ids bound to chips (a11y → axe)
- `baselineAt` / `seatsActivatedAt` for before/after coverage
- `catalogVersion`

Chips are composition. HIPAA is a function chip on Security, labeled **flag for you**, never “approved.”

## Runtime protocol (locked)

On every user prompt the hook injects team lead brief + roster cards + rules:

1. Classify smalltalk vs work. Smalltalk → team lead only.
2. Work → match roster. Skip allowed with a one-line reason.
3. Spawn matching custom agents and/or ad-hoc ghosts. No numeric spawn cap: weigh each seat's token cost against the risk of poor work if they sit out.
4. Answer as the team lead. End work replies with:

```text
<!--table:consult
class:work
a11y:skipped:no UI
qa:used
-->
```

Missing trailer on a work prompt → **protocol miss** (the “team lead didn’t look” signal). Ghosts are not persisted.

## Setup health (on the table)

Draft / Unproven / Working / Decorative / Gaps — computed from brief completeness, `whenToConsider`, tool-required chips, protocol files, and (after 10 work prompts) dead seats, hyperactive seats, skip-marked-wrong.

**Unproven** means the table is assembled but results are not evidence yet. Health reads the same proof object as analytics: `workPrompts / 10`, consult trailer rate, protocol misses.

## Analytics (honest)

North star: **reminder rate down**; **coverage when it should fire up** (UI-ish prompt → a11y considered). Baseline = after install, before seats activated, vs after. Never lead with tokens, speed, or LLM-as-judge.

Until 10 work prompts, coverage and reminder rate are labeled **unproven** — counts stay visible, they do not count as a verdict. v1 coverage heuristic: path/intent keywords (`tsx`/`css`/`ui` → a11y; copy/i18n/fr → i18n).

## Catalog

Dozens of **jobs** (Designer through SRE, PM, Support, Data, …) and **functions** (a11y, tests, auth, performance, GDPR, …), plus language/stack metadata. One seat = one job + N functions + metadata.

**Preformed teams** seat a supporting table for a job category (frontend, backend, product, design, …). Complements, not copies: a frontend engineer gets Designer / QA / Writer, not another frontend. Duplicate jobs and the team lead’s own job are skipped. Hire overlay starts with teams; one-off coworkers still compose from chips.

Default prompts ship with every job, function, and metadata chip. Fork a prompt on the seat to make it specific. Compliance chips stay **flag for you**, never “approved.”

## Out of v1

Claude.ai compile, fake compliance, prompt playground as home, always-run-all-seats, Mixpanel vanity scores, shared/team manager.
