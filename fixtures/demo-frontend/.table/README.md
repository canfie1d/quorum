# Table harness

`.table/harness.json` is the source of truth. The Table app compiles it into:

- a generated block in `CLAUDE.md`
- `.claude/agents/*.md` (one file per seated/bench coworker)
- `.claude/skills/table-roster/` (roster cards)
- `.claude/hooks/table-*.mjs` plus entries in `.claude/settings.json`

The consider/skip protocol is **locked**. It lives in the Skill and the UserPromptSubmit hook, not in 12's editable brief.

Runtime events append to `runs.jsonl`. Do not treat generated markdown as the model.
