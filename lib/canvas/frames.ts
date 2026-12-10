import type { Generation } from '@/lib/supabase/types'
import type { Rect, Size } from './placement'

// A generation renders as a frame: header with the prompt + a 2x2 grid (or one big tile for upscales).
export const FRAME_PAD = 10
export const FRAME_HEADER = 52
export const TILE_GAP = 8
export const GRID_TILE = 220
export const UPSCALE_TILE = 380

export function frameSize(mode: Generation['mode']): Size {
  if (mode === 'upscale') return { width: UPSCALE_TILE + FRAME_PAD * 2, height: FRAME_HEADER + UPSCALE_TILE + FRAME_PAD }
  const grid = GRID_TILE * 2 + TILE_GAP
  return { width: grid + FRAME_PAD * 2, height: FRAME_HEADER + grid + FRAME_PAD }
}

// Box of one tile inside its frame, in canvas coordinates.
export function tileRect(frame: Rect, mode: Generation['mode'], position: number): Rect {
  if (mode === 'upscale') return { x: frame.x + FRAME_PAD, y: frame.y + FRAME_HEADER, width: UPSCALE_TILE, height: UPSCALE_TILE }
  const col = position % 2
  const row = Math.floor(position / 2)
  return {
    x: frame.x + FRAME_PAD + col * (GRID_TILE + TILE_GAP),
    y: frame.y + FRAME_HEADER + row * (GRID_TILE + TILE_GAP),
    width: GRID_TILE,
    height: GRID_TILE,
  }
}
