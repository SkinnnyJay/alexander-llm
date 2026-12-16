/** Default timeout for the runner/Docker exec port (10 minutes). */
const RUNNER_TIMEOUT_MINUTES = 10
const MS_PER_MINUTE = 60_000
export const RUNNER_DEFAULT_TIMEOUT_MS = RUNNER_TIMEOUT_MINUTES * MS_PER_MINUTE

/** Vault pages retrieved as context for a question. */
export const CONTEXT_HIT_LIMIT = 10

/** Characters read from each retrieved page. */
export const CONTEXT_SNIPPET_CHARS = 8000
