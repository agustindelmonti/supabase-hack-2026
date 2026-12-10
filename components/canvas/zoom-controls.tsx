import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

type CanvasZoomControlsProps = {
  scale: number
  canZoomIn: boolean
  canZoomOut: boolean
  onZoomIn: () => void
  onZoomOut: () => void
}

export function CanvasZoomControls({ scale, canZoomIn, canZoomOut, onZoomIn, onZoomOut }: CanvasZoomControlsProps) {
  return (
    <div
      role="group"
      aria-label="Controles de zoom"
      className="flex flex-col items-center gap-1 rounded-lg border border-border bg-card/90 p-1 shadow-sm backdrop-blur"
    >
      <Button variant="ghost" size="icon" aria-label="Acercar" onClick={onZoomIn} disabled={!canZoomIn}>
        <Plus aria-hidden="true" />
      </Button>
      <span className="w-11 text-center font-mono text-xs tabular-nums text-muted-foreground">
        {Math.round(scale * 100)}%
      </span>
      <Button variant="ghost" size="icon" aria-label="Alejar" onClick={onZoomOut} disabled={!canZoomOut}>
        <Minus aria-hidden="true" />
      </Button>
    </div>
  )
}
