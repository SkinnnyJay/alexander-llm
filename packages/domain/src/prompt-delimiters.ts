const PROMPT_TAGS = /<(\/?)(vault-content|vault-context|question|answer|user-question)(?=[\s/>])/gi

/**
 * Neutralizes the XML-style tags that wrap untrusted text in LLM prompts, so a vault page
 * or question cannot close its own block and pose as instructions.
 */
export function escapePromptDelimiters(text: string): string {
  return text.replace(PROMPT_TAGS, "&lt;$1$2")
}
