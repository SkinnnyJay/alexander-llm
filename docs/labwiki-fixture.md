# LabWiki fixture

**Decision:** M2 smoke and CI use the **canned** workspace at `fixtures/labwiki-mini-repo` (Node prints `LABWIKI_METRIC=…` via `run.mjs`). This avoids coupling the gate to an external benchmark repository.

**V1 additions (Phase C):**
- Default Docker image is `node:24-bookworm`.
- `ResearchConfigSchema` supports optional `patchCommand: string[]`. When present and judge says `keep`, the command runs in the same container with an rw mount. A `labwiki.patch` journal event is recorded.
- Unit tests validate fixture `research.yaml` parsing and metric regex matching without Docker.

**When to switch:** Replace the workspace with a real target repo by pointing `--workspace` / `hostWorkspace` at that directory and authoring a `research.yaml` beside it.
