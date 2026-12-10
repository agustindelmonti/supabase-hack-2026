'use client'

import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from 'react'
import { Loader2, Maximize2, Shuffle, Star } from 'lucide-react'
import { FRAME_HEADER, FRAME_PAD, GRID_TILE, TILE_GAP, UPSCALE_TILE, frameSize } from '@/lib/canvas/frames'
import type { BrandImage, Generation } from '@/lib/supabase/types'
import { cn } from '@/lib/utils'

const MODE_LABEL = { grid: 'Grilla', variation: 'Variación', upscale: 'Upscale' } as const
const KIND_LABEL = { logo: 'Logo', icon: 'Ícono', pattern: 'Patrón', mockup: 'Mockup', social: 'Social' } as const

type Props = {
  generation: Generation
  images: BrandImage[]
  urls: Record<string, string>
  position: { x: number; y: number }
  isSelected: boolean
  selectedImageId: string | null
  onPointerDown: (event: ReactPointerEvent<HTMLElement>, imageId: string | null) => void
  onContextMenu: (event: ReactMouseEvent, imageId: string | null) => void
  onUpscale: (image: BrandImage) => void
  onVary: (image: BrandImage) => void
  onFavorite: (image: BrandImage) => void
}

export function GenerationFrame({
  generation,
  images,
  urls,
  position,
  isSelected,
  selectedImageId,
  onPointerDown,
  onContextMenu,
  onUpscale,
  onVary,
  onFavorite,
}: Props) {
  const size = frameSize(generation.mode)
  const slots = generation.mode === 'upscale' ? 1 : 4
  const tile = generation.mode === 'upscale' ? UPSCALE_TILE : GRID_TILE
  const byPosition = new Map(images.map(image => [image.position, image]))
  const pending = generation.status === 'pending'

  return (
    <article
      aria-label={`${MODE_LABEL[generation.mode]}: ${generation.prompt}`}
      onPointerDown={event => onPointerDown(event, null)}
      onContextMenu={event => onContextMenu(event, null)}
      className={cn(
        'absolute cursor-grab touch-none rounded-xl border bg-card shadow-sm transition-shadow active:cursor-grabbing',
        isSelected ? 'border-primary ring-2 ring-primary/25 shadow-md' : 'border-border hover:shadow-md',
      )}
      style={{ left: position.x, top: position.y, width: size.width, height: size.height }}
    >
      <header className="flex items-start gap-2 px-3 pt-2.5" style={{ height: FRAME_HEADER }}>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span className={cn(generation.mode !== 'grid' && 'text-primary')}>{MODE_LABEL[generation.mode]}</span>
            <span aria-hidden="true">·</span>
            <span>{KIND_LABEL[generation.asset_kind]}</span>
            {pending && <Loader2 className="size-3 animate-spin text-primary" aria-label="Generando" />}
            {generation.status === 'failed' && <span className="text-destructive">Falló</span>}
          </p>
          <p className="truncate text-sm leading-snug" title={generation.prompt}>
            {generation.prompt}
          </p>
        </div>
      </header>

      <div
        className="absolute grid"
        style={{
          left: FRAME_PAD,
          top: FRAME_HEADER,
          gap: TILE_GAP,
          gridTemplateColumns: `repeat(${slots === 4 ? 2 : 1}, ${tile}px)`,
        }}
      >
        {Array.from({ length: slots }, (_, index) => {
          const image = byPosition.get(index)
          const url = image && urls[image.storage_path]
          const selected = image && image.id === selectedImageId
          return (
            <div
              key={index}
              onPointerDown={event => {
                if (!image) return
                event.stopPropagation()
                onPointerDown(event, image.id)
              }}
              onContextMenu={event => {
                if (!image) return
                event.stopPropagation()
                onContextMenu(event, image.id)
              }}
              className={cn(
                'group relative overflow-hidden rounded-lg bg-muted',
                selected && 'outline-2 outline-offset-2 outline-primary',
              )}
              style={{ width: tile, height: tile }}
            >
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt={`Opción ${index + 1}`} draggable={false} className="size-full object-cover" />
              ) : generation.status === 'failed' && !image ? (
                <div className="grid size-full place-items-center text-xs text-destructive">Sin imagen</div>
              ) : (
                <div className="size-full animate-pulse bg-gradient-to-br from-muted via-secondary to-muted" />
              )}

              {image && url && (
                <>
                  <span className="absolute left-2 top-2 rounded bg-background/80 px-1.5 font-mono text-[10px] text-muted-foreground backdrop-blur">
                    {index + 1}
                  </span>
                  {image.is_favorite && (
                    <Star className="absolute right-2 top-2 size-4 fill-yellow-400 text-yellow-500 drop-shadow" />
                  )}
                  <div
                    className="absolute inset-x-2 bottom-2 flex justify-center gap-1 opacity-0 transition group-hover:opacity-100"
                    onPointerDown={event => event.stopPropagation()}
                  >
                    {generation.mode !== 'upscale' && (
                      <TileAction label={`Upscale ${index + 1}`} onClick={() => onUpscale(image)}>
                        <Maximize2 className="size-3.5" /> U{index + 1}
                      </TileAction>
                    )}
                    <TileAction label={`Variar ${index + 1}`} onClick={() => onVary(image)}>
                      <Shuffle className="size-3.5" /> V{index + 1}
                    </TileAction>
                    <TileAction label={image.is_favorite ? 'Quitar del kit' : 'Agregar al kit'} onClick={() => onFavorite(image)}>
                      <Star className={cn('size-3.5', image.is_favorite && 'fill-yellow-400 text-yellow-500')} />
                    </TileAction>
                  </div>
                </>
              )}
            </div>
          )
        })}
      </div>
    </article>
  )
}

function TileAction({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-7 items-center gap-1 rounded-md bg-background/90 px-2 font-mono text-[11px] font-medium shadow-sm backdrop-blur hover:bg-primary hover:text-primary-foreground"
    >
      {children}
    </button>
  )
}
