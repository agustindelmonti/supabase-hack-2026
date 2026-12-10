'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'

type Provider = 'google' | 'github'

const PROVIDERS: { id: Provider; label: string }[] = [
  { id: 'google', label: 'Continuar con Google' },
  { id: 'github', label: 'Continuar con GitHub' },
]

function LoginForm() {
  const params = useSearchParams()
  const router = useRouter()
  const [error, setError] = useState<string | null>(params.get('error'))
  const [pending, setPending] = useState<Provider | 'guest' | null>(null)

  async function guest() {
    setPending('guest')
    setError(null)
    const { error } = await createClient().auth.signInAnonymously()
    if (error) {
      setPending(null)
      return setError(error.message)
    }
    router.push(params.get('next') ?? '/brands')
    router.refresh()
  }

  async function signIn(provider: Provider) {
    setPending(provider)
    setError(null)
    const next = params.get('next') ?? '/brands'
    const { error } = await createClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    })
    if (error) {
      setPending(null)
      setError(error.message)
    }
  }

  return (
    <div className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-6 shadow-sm">
      <div>
        <h1 className="text-xl font-semibold">Entrar a BrandForge</h1>
        <p className="text-sm text-muted-foreground">Tu marca, en cuatro variaciones por vez.</p>
      </div>
      {PROVIDERS.map(p => (
        <Button
          key={p.id}
          type="button"
          variant="outline"
          className="w-full"
          disabled={pending !== null}
          onClick={() => signIn(p.id)}
        >
          {pending === p.id ? 'Redirigiendo…' : p.label}
        </Button>
      ))}
      <Button type="button" className="w-full" disabled={pending !== null} onClick={guest}>
        {pending === 'guest' ? 'Entrando…' : 'Probar sin cuenta'}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  )
}
