"use client"

import { MUTED_TEXT } from "@/lib/styles"
import { useLogin } from "./use-login"

const PASSWORD_FIELD_ID = "password-field"

export default function LoginPage() {
  const { password, setPassword, error, loading, handleSubmit } = useLogin()

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-lg border border-zinc-800 bg-zinc-900 p-6"
      >
        <h1 className="text-xl font-semibold text-zinc-100">Compendium</h1>
        <p className={MUTED_TEXT}>Enter password to continue.</p>
        <label htmlFor={PASSWORD_FIELD_ID} className="block text-sm text-zinc-300">
          Password
        </label>
        <input
          id={PASSWORD_FIELD_ID}
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-400 outline-none focus:border-zinc-500"
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={loading || !password}
          className="w-full rounded bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-200 disabled:opacity-50"
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  )
}
