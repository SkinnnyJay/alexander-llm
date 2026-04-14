# LabWiki V0 fixture decision

**Decision:** M2 smoke and CI use the **canned** workspace at `fixtures/labwiki-mini-repo` (Node prints `LABWIKI_METRIC=…` via `run.mjs`). This avoids coupling the gate to an external benchmark repository.

**When to switch:** Replace the workspace with a real target repo by pointing `--workspace` / `hostWorkspace` at that directory and authoring a `research.yaml` beside it.
