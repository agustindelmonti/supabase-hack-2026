'use client'

import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from 'react'
import type { CanvasItem } from '@/lib/supabase/types'
import { cn } from '@/lib/utils'

type Props = {
  item: CanvasItem
  url: string | undefined
  position: { x: number; y: number }
  isSelected: boolean
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  onContextMenu: (event: ReactMouseEvent) => void
}

export function ItemCard({ item, url, position, isSelected, onPointerDown, onContextMenu }: Props) {
  const isNote = item.kind === 'note'
  return (
    <article
      aria-label={isNote ? `Nota: ${item.body}` : 'Referencia'}
      onPointerDown={onPointerDown}
      onContextMenu={onContextMenu}
      className={cn(
        'absolute flex cursor-grab touch-none flex-col overflow-hidden rounded-lg border shadow-sm active:cursor-grabbing',
        isNote ? 'bg-[oklch(0.97_0.05_95)] -rotate-1' : 'bg-card',
        isSelected ? 'border-primary ring-2 ring-primary/25' : 'border-border',
      )}
      style={{ left: position.x, top: position.y, width: item.width, height: item.height }}
    >
      {isNote ? (
        <p className="flex-1 overflow-hidden whitespace-pre-wrap p-4 text-pretty text-sm leading-relaxed">{item.body}</p>
      ) : url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={item.body ?? 'Referencia'} draggable={false} className="min-h-0 flex-1 object-cover" />
      ) : (
        <div className="flex-1 animate-pulse bg-muted" />
      )}
      <footer className="border-t border-border/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
        {isNote ? 'Nota' : 'Referencia'}
      </footer>
    </article>
  )
}
