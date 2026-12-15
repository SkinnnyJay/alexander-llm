# LabWiki

LabWiki runs an experiment in Docker, reads a metric from its output and records the result in the vault.

1. Create a `research/run-<id>` branch in the vault.
2. Run `runCommand` in a container with the workspace mounted at `/work`.
3. Read the metric with `metricRegex` and compare it with `baselineMetric`. With an LLM key, a judge model also reviews the output.
4. Write a run page on the branch. A kept run with a numeric metric is marked verified and merged into `main`; other runs stay on their branch.

`research.yaml` runs commands on your Docker host with your workspace mounted. Only run configurations you trust.

## Try the fixture

Requires Docker and a vault (`pnpm setup:vault`).

```bash
pnpm smoke:labwiki
```

The fixture in `fixtures/labwiki-mini-repo/` prints a fixed metric.

## Your own workspace

```yaml
targetFiles: []
runCommand: ["node", "run.mjs"]
metricRegex: LABWIKI_METRIC=([0-9.]+)
better: lower
baselineMetric: 1.0
```

`patchCommand` is optional. When set, the workspace is mounted read-write and the command runs after a kept result.

```bash
pnpm compendium research -c research.yaml -w /path/to/workspace
```

The default image is `node:24-bookworm`; change it with `--image`.
