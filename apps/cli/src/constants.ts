import { ActorSchema } from "@alexander-llm/contracts"

export const CLI_ACTOR = ActorSchema.enum.cli
export const UTF8 = "utf-8"
export const DEFAULT_VAULT_PATH = "./labwiki/vault"
export const ENV_LOCAL_FILE = ".env.local"
export const GIT_DIR = ".git"
export const VENV_DIR = ".venv"
export const WINDOWS_PLATFORM = "win32"

export const Providers = { openai: "openai", anthropic: "anthropic", none: "none" } as const

export type ProviderChoice = (typeof Providers)[keyof typeof Providers]

export const API_KEY_VARS = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
} as const
