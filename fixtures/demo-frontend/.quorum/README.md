# Quorum

`.claude/agents/` is the table. Quorum reads those files and writes them back. It also compiles:

- a pointer in `CLAUDE.md`
- `.claude/hooks/quorum-*.mjs` plus entries in `.claude/settings.json`

Roster cards are not stored here. On each prompt the UserPromptSubmit hook builds them from the agent files and injects them with the locked consider/skip protocol.

Optional instructions live in `.quorum/instructions.md`. When that file has text, the same hook adds it to the system prompt.

Runtime events append to `runs.jsonl`.

The roster hooks ask TypeSafe Jev at `https://api.typesafe.ai/v1/systemone`. Set `TYPESAFE_API_KEY` in the environment or a gitignored `.env`. A key saved in the Quorum app is used when the environment has none. Pin another target with `JEV_ENDPOINT` / `TYPESAFE_BASE_URL` / `JEV_MODEL`.
