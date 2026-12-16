import { useRouter } from "next/navigation"
import { type FormEvent, useState } from "react"

export function useLogin() {
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      })
      if (res.ok) {
        router.push("/")
        router.refresh()
      } else {
        setError("Invalid password")
      }
    } catch {
      setError("Network error")
    } finally {
      setLoading(false)
    }
  }

  return { password, setPassword, error, loading, handleSubmit }
}
