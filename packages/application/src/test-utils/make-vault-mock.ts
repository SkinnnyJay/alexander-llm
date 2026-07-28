import { vi } from "vitest"
import type { VaultPort } from "../ports"

export function makeVaultMock(overrides?: Partial<VaultPort>): VaultPort {
  return {
    readRaw: vi.fn(),
    readPage: vi.fn(),
    writeRaw: vi.fn(),
    writePage: vi.fn(),
    appendJournal: vi.fn(),
    branch: vi.fn(),
    merge: vi.fn(),
    diff: vi.fn(),
    ...overrides,
  }
}
