'use client'

import { useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { ImagePlus, Loader2, Palette, Shuffle, Sparkles, StickyNote, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DictationButton } from '@/components/ui/dictation'
import type { AssetKind } from '@/lib/supabase/types'
import { cn } from '@/lib/utils'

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

export type PromptSource = { imageId: string; label: string; url?: string }

type Props = {
  source: PromptSource | null
  onClearSource: () => void
  onGenerate: (prompt: string, kind: AssetKind) => Promise<void>
  onAddNote: (body: string) => void
  onAddReference: (file: File) => void
  onAddPalette: (instruction: string) => Promise<void>
  paletteBusy: boolean
}

export function PromptBar({ source, onClearSource, onGenerate, onAddNote, onAddReference, onAddPalette, paletteBusy }: Props) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState<AssetKind>('logo')
  const [pending, setPending] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const hasText = text.trim().length > 0

  async function submit() {
    const prompt = text.trim()
    // From a selected image an empty prompt is fine: it's a plain V (variation)
    if ((!prompt && !source) || pending) return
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

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file) onAddReference(file)
  }

  return (
    <section
      aria-label="Generar en el moodboard"
      className="absolute bottom-4 left-1/2 z-20 w-[min(680px,calc(100%-2rem))] -translate-x-1/2 space-y-2 rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur"
    >
      {source ? (
        <div className="flex items-center gap-3 rounded-md bg-primary/8 px-2 py-1.5 text-xs">
          {source.url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={source.url} alt="" className="size-8 rounded object-cover" />
          )}
          <p className="min-w-0 flex-1 truncate">
            <span className="mr-2 font-mono uppercase tracking-wider text-primary">Variar desde</span>
            {source.label}
          </p>
          <Button variant="ghost" size="icon-xs" onClick={onClearSource} aria-label="Quitar imagen de origen">
            <X />
          </Button>
        </div>
      ) : (
        <>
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
        </>
      )}
      <div className="flex items-end gap-2">
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={onKeyDown}
          rows={2}
          maxLength={1000}
          placeholder={
            source
              ? 'Qué cambiar de esta opción (vacío = variación libre)'
              : '/imagine un mate futurista con circuitos, tonos verde y crema'
          }
          className="min-h-12 flex-1 resize-none rounded-md border border-input bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <DictationButton value={text} onChange={v => setText(v.slice(0, 1000))} className="mb-2" />
        <div className="flex shrink-0 flex-col gap-1.5">
          <Button onClick={submit} disabled={(!hasText && !source) || pending} className={cn('h-9 px-4')}>
            {source ? <Shuffle /> : <Sparkles />}
            {source ? 'Variar' : 'Generar 4'}
          </Button>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={!hasText}
              title="Pegar como nota en el tablero"
              onClick={() => {
                onAddNote(text.trim())
                setText('')
              }}
            >
              <StickyNote /> Nota
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              title="Paleta de colores (usa el texto como indicación)"
              aria-label="Generar paleta"
              disabled={paletteBusy}
              onClick={async () => {
                const instruction = text.trim()
                setText('')
                await onAddPalette(instruction)
              }}
            >
              {paletteBusy ? <Loader2 className="animate-spin" /> : <Palette />}
            </Button>
            <Button variant="outline" size="icon-sm" title="Subir referencia" aria-label="Subir referencia" onClick={() => fileRef.current?.click()}>
              <ImagePlus />
            </Button>
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={onFile} />
        </div>
      </div>
    </section>
  )
}
