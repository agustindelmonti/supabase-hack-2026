'use client'

import { useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Check, Loader2, Shuffle } from 'lucide-react'
import type { CanvasItem, Swatch } from '@/lib/supabase/types'
import { cn } from '@/lib/utils'

const QUICK = ['Más cálida', 'Más fría', 'Más contraste', 'Pastel', 'Más dark']

type Props = {
  item: CanvasItem
  position: { x: number; y: number }
  isSelected: boolean
  isApplied: boolean
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  onContextMenu: (event: ReactMouseEvent) => void
  onIterate: (instruction: string) => Promise<void>
  onChangeSwatch: (index: number, hex: string) => void
  onApply: () => void
}

// Text color that stays legible on top of a swatch
function inkFor(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.6 ? '#1a1a1a' : '#ffffff'
}

export function PaletteCard({ item, position, isSelected, isApplied, onPointerDown, onContextMenu, onIterate, onChangeSwatch, onApply }: Props) {
  const [instruction, setInstruction] = useState('')
  const [busy, setBusy] = useState(false)
  const swatches: Swatch[] = item.data ?? []
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation()

  async function iterate(text: string) {
    if (busy) return
    setBusy(true)
    await onIterate(text)
    setBusy(false)
    setInstruction('')
  }

  return (
    <article
      aria-label={`Paleta: ${item.body ?? ''}`}
      onPointerDown={onPointerDown}
      onContextMenu={onContextMenu}
      className={cn(
        'absolute flex cursor-grab touch-none flex-col overflow-hidden rounded-xl border bg-card shadow-sm active:cursor-grabbing',
        isSelected ? 'border-primary ring-2 ring-primary/25' : 'border-border',
      )}
      style={{ left: position.x, top: position.y, width: item.width, height: item.height }}
    >
      <header className="flex items-center justify-between gap-2 px-3 pt-2 pb-1.5">
        <p className="min-w-0 truncate font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          Paleta · <span className="normal-case tracking-normal">{item.body}</span>
        </p>
        <button
          type="button"
          onPointerDown={stop}
          onClick={onApply}
          className={cn(
            'flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition',
            isApplied ? 'border-primary bg-primary text-primary-foreground' : 'hover:border-primary',
          )}
          title="Usar estos colores en las próximas generaciones"
        >
          {isApplied && <Check className="size-3" />} {isApplied ? 'Paleta de la marca' : 'Aplicar a la marca'}
        </button>
      </header>

      <ul className="mx-3 flex min-h-0 flex-1 overflow-hidden rounded-lg">
        {swatches.map((swatch, index) => (
          <li key={index} className="relative flex min-w-0 flex-1 flex-col justify-end p-2" style={{ backgroundColor: swatch.hex, color: inkFor(swatch.hex) }}>
            <label onPointerDown={stop} className="absolute inset-0 cursor-pointer" title="Editar color">
              <input
                type="color"
                value={swatch.hex.toLowerCase()}
                onChange={event => onChangeSwatch(index, event.target.value.toUpperCase())}
                className="sr-only"
              />
            </label>
            <span className="pointer-events-none truncate text-[11px] font-medium leading-tight">{swatch.name}</span>
            <span className="pointer-events-none truncate font-mono text-[10px] opacity-80">{swatch.hex}</span>
            <span className="pointer-events-none truncate text-[9px] uppercase tracking-wider opacity-70">{swatch.role}</span>
          </li>
        ))}
      </ul>

      <div className="space-y-1.5 p-2.5" onPointerDown={stop}>
        <div className="flex gap-1 overflow-x-auto">
          {QUICK.map(q => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => iterate(q)}
              className="shrink-0 rounded-full border bg-background px-2 py-0.5 text-[11px] text-muted-foreground hover:border-primary hover:text-foreground disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
        <form
          className="flex gap-1.5"
          onSubmit={event => {
            event.preventDefault()
            iterate(instruction)
          }}
        >
          <input
            value={instruction}
            onChange={event => setInstruction(event.target.value)}
            placeholder="Iterar: menos saturada, sumá un verde…"
            maxLength={300}
            className="h-7 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <button
            type="submit"
            disabled={busy}
            className="flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Shuffle className="size-3.5" />} Iterar
          </button>
        </form>
      </div>
    </article>
  )
}
