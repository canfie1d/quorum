# Quorum

`.claude/agents/` is the table. Quorum reads those files and writes them back. It also compiles:

- a pointer in `CLAUDE.md`
- `.claude/hooks/quorum-*.mjs` plus entries in `.claude/settings.json`

Roster cards are not stored here. On each prompt the UserPromptSubmit hook builds them from the agent files and injects them with the locked consider/skip protocol.

Optional instructions live in `.quorum/instructions.md`. When that file has text, the same hook adds it to the system prompt.

Runtime events append to `runs.jsonl`.

The roster hooks always ask a System One server at `http://127.0.0.1:8000` (jeff, OpenJev, or anything speaking `POST /v1/systemone`). The Quorum desktop app starts that server. Pin another target with `JEV_ENDPOINT` / `TYPESAFE_BASE_URL` / `JEV_MODEL`. A `TYPESAFE_API_KEY` in the environment or a gitignored `.env` still selects TypeSafe's hosted Jev.
