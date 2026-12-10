'use client'

import { useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { DictationButton } from '@/components/ui/dictation'
import type { AssetKind } from '@/lib/supabase/types'

const KINDS: { value: AssetKind; label: string }[] = [
  { value: 'logo', label: 'Logo' },
  { value: 'icon', label: 'Ícono de app' },
  { value: 'pattern', label: 'Patrón' },
  { value: 'mockup', label: 'Mockup' },
  { value: 'social', label: 'Post social' },
]

// Default prompts per asset kind: one click fills the bar, so demos show the use cases fast
const SUGGESTIONS: Record<AssetKind, string[]> = {
  logo: ['Monograma con la inicial, trazo grueso y geométrico', 'Wordmark con una ligadura que cuente qué hace la marca', 'Isotipo abstracto que funcione en 16px'],
  icon: ['Ícono de app con el símbolo de la marca sobre fondo sólido', 'Mascota simpática en un squircle, estilo sticker'],
  pattern: ['Patrón repetible con el isotipo y formas simples', 'Textura para packaging inspirada en el rubro'],
  mockup: ['Tarjeta, tote bag y pantalla de celular con la identidad', 'Fachada de local con cartel y vidriera de la marca'],
  social: ['Post de lanzamiento: "Ya llegamos" con el logo grande', 'Anuncio de feature nueva con titular bold'],
}

export function PromptBar({ onGenerate }: { onGenerate: (prompt: string, kind: AssetKind) => Promise<void> }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState<AssetKind>('logo')
  const [pending, setPending] = useState(false)

  async function submit() {
    const prompt = text.trim()
    if (!prompt || pending) return
    setPending(true)
    setText('')
    await onGenerate(prompt, kind)
    setPending(false)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    submit()
  }

  return (
    <section className="fixed bottom-4 left-1/2 w-[min(720px,calc(100%-2rem))] -translate-x-1/2 space-y-2 rounded-xl border bg-card p-3 shadow-lg">
      <div className="flex flex-wrap gap-1">
        {KINDS.map(k => (
          <Button key={k.value} size="xs" variant={kind === k.value ? 'default' : 'ghost'} onClick={() => setKind(k.value)}>
            {k.label}
          </Button>
        ))}
      </div>
      {!text && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {SUGGESTIONS[kind].map(suggestion => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setText(suggestion)}
              className="shrink-0 rounded-full border bg-background px-2.5 py-1 text-xs text-muted-foreground transition hover:border-primary hover:text-foreground"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-end gap-2">
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={onKeyDown}
          rows={2}
          maxLength={1000}
          placeholder="/imagine un mate futurista con circuitos, tonos verde y crema"
          className="min-h-12 flex-1 resize-none rounded-md border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <DictationButton value={text} onChange={v => setText(v.slice(0, 1000))} className="mb-2" />
        <Button onClick={submit} disabled={!text.trim() || pending} className="h-12 px-5">
          Generar 4
        </Button>
      </div>
    </section>
  )
}
