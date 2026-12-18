const PROMPT_TAGS =
  /<(\s*\/?\s*)(vault-content|vault-context|question|answer|user-question|run-output)(?![\w-])/gi

/**
 * Neutralizes the XML-style tags that wrap untrusted text in LLM prompts, so a vault page,
 * a question or container output cannot close its own block and pose as instructions.
 */
export function escapePromptDelimiters(text: string): string {
  return text.replace(PROMPT_TAGS, "&lt;$1$2")
}
