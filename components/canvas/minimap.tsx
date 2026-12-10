import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Box } from '@/lib/canvas/links'
import type { Size } from '@/lib/canvas/placement'
import { type Point, type View, unionBounds } from '@/lib/canvas/view'

const MINIMAP_WIDTH_PX = 208
const MINIMAP_HEIGHT_PX = 136
const MINIMAP_PADDING_WORLD = 120

type CanvasMinimapProps = {
  boxes: Box[]
  view: View
  surface: Size
  onNavigate: (point: Point) => void
}

export function CanvasMinimap({ boxes, view, surface, onNavigate }: CanvasMinimapProps) {
  const viewport: Box = {
    x: -view.x / view.scale,
    y: -view.y / view.scale,
    width: surface.width / view.scale,
    height: surface.height / view.scale,
  }
  const bounds = unionBounds([...boxes, viewport], MINIMAP_PADDING_WORLD)
  if (!bounds) return null

  const scale = Math.min(MINIMAP_WIDTH_PX / bounds.width, MINIMAP_HEIGHT_PX / bounds.height)

  function toMinimapStyle(box: Box) {
    return {
      left: (box.x - bounds!.x) * scale,
      top: (box.y - bounds!.y) * scale,
      width: box.width * scale,
      height: box.height * scale,
    }
  }

  function navigateToPointer(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    onNavigate({
      x: (event.clientX - rect.left) / scale + bounds!.x,
      y: (event.clientY - rect.top) / scale + bounds!.y,
    })
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    navigateToPointer(event)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    navigateToPointer(event)
  }

  return (
    <div
      role="group"
      aria-label="Minimapa del lienzo"
      className="rounded-lg border border-border bg-card/90 p-2 shadow-sm backdrop-blur"
    >
      <div
        className="relative cursor-pointer touch-none overflow-hidden rounded-sm bg-muted"
        style={{ width: MINIMAP_WIDTH_PX, height: MINIMAP_HEIGHT_PX }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
      >
        {boxes.map((box, index) => (
          <div
            key={index}
            className="absolute rounded-[2px] bg-muted-foreground/50"
            style={toMinimapStyle(box)}
          />
        ))}
        <div
          className="absolute rounded-[2px] border border-primary bg-primary/10"
          style={toMinimapStyle(viewport)}
        />
      </div>
    </div>
  )
}
