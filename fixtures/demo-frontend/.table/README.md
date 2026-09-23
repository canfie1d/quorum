# Quorum harness

`.table/harness.json` is the source of truth. The Quorum app compiles it into:

- a generated block in `CLAUDE.md`
- `.claude/agents/*.md` (one file per coworker)
- `.claude/skills/table-roster/` (roster cards)
- `.claude/hooks/table-*.mjs` plus entries in `.claude/settings.json`

The consider/skip protocol is **locked**. It lives in the Skill and the UserPromptSubmit hook, not in the team lead's editable brief.

Runtime events append to `runs.jsonl`. Do not treat generated markdown as the model.

To let an open-source System One server (jeff, OpenJev, or anything speaking `POST /v1/systemone`) match the roster, set `"jev": { "enabled": true }` in `harness.json` and run the server on `http://127.0.0.1:8000`. Pin a different target with `jev.endpoint` / `jev.model`, or at runtime with `JEV_ENDPOINT` / `TYPESAFE_BASE_URL` / `JEV_MODEL`. A `TYPESAFE_API_KEY` still selects TypeSafe's hosted Jev.
