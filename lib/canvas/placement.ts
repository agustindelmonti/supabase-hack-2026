export type Point = { x: number; y: number }
export type Size = { width: number; height: number }
export type Rect = Point & Size

const PLACEMENT_GAP = 48
const PLACEMENT_STEP_PX = 24
const SEARCH_RADIUS_PX = 1600

function intersectsWithGap(candidate: Rect, obstacle: Rect) {
  return (
    candidate.x < obstacle.x + obstacle.width + PLACEMENT_GAP &&
    candidate.x + candidate.width + PLACEMENT_GAP > obstacle.x &&
    candidate.y < obstacle.y + obstacle.height + PLACEMENT_GAP &&
    candidate.y + candidate.height + PLACEMENT_GAP > obstacle.y
  )
}

function isInside(candidate: Rect, area: Rect) {
  return (
    candidate.x >= area.x &&
    candidate.y >= area.y &&
    candidate.x + candidate.width <= area.x + area.width &&
    candidate.y + candidate.height <= area.y + area.height
  )
}

// Picks the free grid position closest to the anchor, preferring positions fully inside visibleArea when one fits.
export function findFreePosition(anchor: Point, size: Size, obstacles: Rect[], visibleArea?: Rect): Point {
  let nearest = anchor
  let nearestDistance = Infinity
  let nearestVisible: Point | null = null
  let nearestVisibleDistance = Infinity

  for (let offsetY = -SEARCH_RADIUS_PX; offsetY <= SEARCH_RADIUS_PX; offsetY += PLACEMENT_STEP_PX) {
    for (let offsetX = -SEARCH_RADIUS_PX; offsetX <= SEARCH_RADIUS_PX; offsetX += PLACEMENT_STEP_PX) {
      const point = { x: anchor.x + offsetX, y: anchor.y + offsetY }
      const candidate: Rect = { ...point, ...size }
      if (obstacles.some(rect => intersectsWithGap(candidate, rect))) continue

      const distance = (point.x - anchor.x) ** 2 + (point.y - anchor.y) ** 2
      if (distance < nearestDistance) {
        nearest = point
        nearestDistance = distance
      }
      if (visibleArea && isInside(candidate, visibleArea) && distance < nearestVisibleDistance) {
        nearestVisible = point
        nearestVisibleDistance = distance
      }
    }
  }

  return nearestVisible ?? nearest
}
