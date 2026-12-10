export type Point = { x: number; y: number }
export type Box = Point & { width: number; height: number }
export type CanvasLink = { id: string; fromId: string; toId: string }
export type ArrowSegment = { x1: number; y1: number; x2: number; y2: number }

const ARROW_GAP_PX = 6

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// Where the segment from the box center toward `target` leaves the box border.
function exitPoint(box: Box, target: Point): Point {
  const center = centerOf(box)
  const dx = target.x - center.x
  const dy = target.y - center.y
  if (dx === 0 && dy === 0) return center

  const scaleX = dx === 0 ? Infinity : box.width / 2 / Math.abs(dx)
  const scaleY = dy === 0 ? Infinity : box.height / 2 / Math.abs(dy)
  const scale = Math.min(scaleX, scaleY)
  return { x: center.x + dx * scale, y: center.y + dy * scale }
}

export function arrowBetween(from: Box, to: Box): ArrowSegment {
  const start = exitPoint(from, centerOf(to))
  const end = exitPoint(to, centerOf(from))
  const length = Math.hypot(end.x - start.x, end.y - start.y) || 1
  const unitX = (end.x - start.x) / length
  const unitY = (end.y - start.y) / length

  return {
    x1: start.x + unitX * ARROW_GAP_PX,
    y1: start.y + unitY * ARROW_GAP_PX,
    x2: end.x - unitX * ARROW_GAP_PX,
    y2: end.y - unitY * ARROW_GAP_PX,
  }
}
