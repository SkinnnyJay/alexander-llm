# LabWiki

LabWiki runs an experiment in Docker, reads a metric from its output and records the result in the vault.

1. Create a `research/run-<id>` branch in the vault.
2. Run `runCommand` in a container with the workspace mounted at `/work`.
3. Read the metric with `metricRegex` and compare it with `baselineMetric`. With an LLM key, a judge model then reviews the output, and its keep or discard decision replaces the numeric comparison.
4. Write a run page on the branch. A kept run with a numeric metric is marked verified and merged into `main`; other runs stay on their branch.

`research.yaml` runs commands on your Docker host with your workspace mounted. Only run configurations you trust. Containers start with no network, 1 GB of memory, 256 processes, all capabilities dropped and `no-new-privileges`; the config can opt in to more (see below).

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

| Field            | Required | Meaning                                                                                                                                      |
| ---------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `runCommand`     | yes      | Command and arguments, run in `/work`                                                                                                        |
| `metricRegex`    | yes      | The first capture group is the metric; matched against stdout and stderr                                                                     |
| `better`         | yes      | `lower` or `higher`                                                                                                                          |
| `baselineMetric` | no       | Value to compare against. Without it, the numeric comparison says keep; an LLM judge, if configured, can override that when a metric matched |
| `targetFiles`    | no       | Paths recorded as backlinks on the run page                                                                                                  |
| `patchCommand`   | no       | Command run after a keep decision                                                                                                            |
| `network`        | no       | `true` gives the container network access. Default `false` (`--network none`)                                                                |
| `memory`         | no       | Container memory limit, such as `512m` or `4g`. Default `1g`                                                                                 |
| `pidsLimit`      | no       | Maximum processes in the container. Default `256`                                                                                            |

With `patchCommand` set, the workspace is mounted read-write for both commands; otherwise it is read-only. The patch also runs when no metric matched, because such a run defaults to keep (it is not merged). Each container run times out after 10 minutes.

```bash
pnpm compendium research -c research.yaml -w /path/to/workspace
```

The default image is `node:24-bookworm`; change it with `--image`.

An experiment that downloads dependencies or calls an API needs `network: true`; without it those steps fail. Each opt-in applies to the run command and the patch command of that config only.
