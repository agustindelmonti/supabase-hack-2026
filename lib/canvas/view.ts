import type { Box } from '@/lib/canvas/links'
import type { Size } from '@/lib/canvas/placement'

export type Point = { x: number; y: number }
export type View = { x: number; y: number; scale: number }
export type ViewInsets = { top: number; right: number; bottom: number; left: number }
export type ScaleLimits = { min: number; max: number }

export function unionBounds(boxes: Box[], padding = 0): Box | null {
  if (boxes.length === 0) return null

  const left = Math.min(...boxes.map(box => box.x))
  const top = Math.min(...boxes.map(box => box.y))
  const right = Math.max(...boxes.map(box => box.x + box.width))
  const bottom = Math.max(...boxes.map(box => box.y + box.height))

  return {
    x: left - padding,
    y: top - padding,
    width: right - left + padding * 2,
    height: bottom - top + padding * 2,
  }
}

export function fitViewToBoxes(boxes: Box[], surface: Size, insets: ViewInsets, limits: ScaleLimits): View {
  const bounds = unionBounds(boxes)
  if (!bounds || surface.width <= 0 || surface.height <= 0) return { x: 0, y: 0, scale: 1 }

  const availableWidth = Math.max(1, surface.width - insets.left - insets.right)
  const availableHeight = Math.max(1, surface.height - insets.top - insets.bottom)
  const fitScale = Math.min(availableWidth / Math.max(bounds.width, 1), availableHeight / Math.max(bounds.height, 1))
  const scale = Math.min(limits.max, Math.max(limits.min, fitScale))

  return {
    scale,
    x: insets.left + (availableWidth - bounds.width * scale) / 2 - bounds.x * scale,
    y: insets.top + (availableHeight - bounds.height * scale) / 2 - bounds.y * scale,
  }
}

export function zoomedView(current: View, scale: number, pivot: Point): View {
  const ratio = scale / current.scale
  return {
    scale,
    x: pivot.x - (pivot.x - current.x) * ratio,
    y: pivot.y - (pivot.y - current.y) * ratio,
  }
}

export function centeredView(point: Point, scale: number, surface: Size): View {
  return {
    scale,
    x: surface.width / 2 - point.x * scale,
    y: surface.height / 2 - point.y * scale,
  }
}
