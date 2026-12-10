'use client'

import Link from 'next/link'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Download, Maximize2, Palette, PenLine, Shuffle, Star, Trash2 } from 'lucide-react'
import { ContextMenu, type MenuItem } from '@/components/canvas/context-menu'
import { GenerationFrame } from '@/components/canvas/generation-frame'
import { ItemCard } from '@/components/canvas/item-card'
import { PaletteCard } from '@/components/canvas/palette-card'
import { CanvasMinimap } from '@/components/canvas/minimap'
import { PromptBar, type PromptSource } from '@/components/canvas/prompt-bar'
import { CanvasZoomControls } from '@/components/canvas/zoom-controls'
import { Button } from '@/components/ui/button'
import { frameSize, tileRect } from '@/lib/canvas/frames'
import { arrowBetween, type Box } from '@/lib/canvas/links'
import { findFreePosition, type Point, type Rect, type Size } from '@/lib/canvas/placement'
import { centeredView, fitViewToBoxes, zoomedView, type View } from '@/lib/canvas/view'
import { createClient } from '@/lib/supabase/client'
import type { AssetKind, Brand, BrandImage, CanvasItem, Generation, GenerationMode, Swatch } from '@/lib/supabase/types'
import { cn } from '@/lib/utils'

const MIN_SCALE = 0.15
const MAX_SCALE = 2.5
const ZOOM_STEP = 1.2
const DRAG_THRESHOLD_PX = 3
const SPAWN_GAP = 96
const MARGIN = 24
const HEADER_RESERVED = 80
const PROMPT_RESERVED = 200
const NOTE_SIZE = { width: 240, height: 160 }
const REFERENCE_SIZE = { width: 260, height: 300 }
const PALETTE_SIZE = { width: 420, height: 250 }
const MENU_W = 224
const MENU_H = 300
const INSETS = { top: HEADER_RESERVED, right: MARGIN, bottom: PROMPT_RESERVED, left: MARGIN }
const BUCKET = 'brand-assets'

type Target = { type: 'gen' | 'item'; id: string }
type Selection = (Target & { imageId?: string | null }) | null
type Gesture =
  | { kind: 'pan'; pointerId: number; startX: number; startY: number; originX: number; originY: number; moved: boolean }
  | {
      kind: 'move'
      pointerId: number
      target: Target
      imageId: string | null
      startX: number
      startY: number
      originX: number
      originY: number
      scale: number
      position: Point
      moved: boolean
    }

type Props = {
  brand: Brand
  initialGenerations: Generation[]
  initialImages: BrandImage[]
  initialItems: CanvasItem[]
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max))
}

function upsert<T extends { id: string }>(list: T[], row: T, merge?: (prev: T, next: T) => T) {
  const prev = list.find(item => item.id === row.id)
  if (!prev) return [...list, row]
  return list.map(item => (item.id === row.id ? (merge ? merge(prev, row) : row) : item))
}

// Keep our local position if a realtime echo arrives before the position update lands
function mergeGeneration(prev: Generation, next: Generation): Generation {
  return next.canvas_x == null ? { ...next, canvas_x: prev.canvas_x, canvas_y: prev.canvas_y } : next
}

export function BrandCanvas({ brand, initialGenerations, initialImages, initialItems }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const [generations, setGenerations] = useState(initialGenerations)
  const [images, setImages] = useState(initialImages)
  const [items, setItems] = useState(initialItems)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 })
  const [surface, setSurface] = useState<Size>({ width: 0, height: 0 })
  const [selection, setSelection] = useState<Selection>(null)
  const [menu, setMenu] = useState<{ items: MenuItem[]; position: Point } | null>(null)
  const [drag, setDrag] = useState<{ key: string; position: Point } | null>(null)
  const [kitOpen, setKitOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [brandColors, setBrandColors] = useState(brand.colors)
  const [paletteBusy, setPaletteBusy] = useState(false)
  const swatchTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const surfaceRef = useRef<HTMLDivElement>(null)
  const gestureRef = useRef<Gesture | null>(null)
  const placingRef = useRef(new Set<string>())
  const fittedRef = useRef(false)

  const imagesById = useMemo(() => new Map(images.map(image => [image.id, image])), [images])
  const generationsById = useMemo(() => new Map(generations.map(g => [g.id, g])), [generations])
  const imagesByGeneration = useMemo(() => {
    const map = new Map<string, BrandImage[]>()
    for (const image of images) map.set(image.generation_id, [...(map.get(image.generation_id) ?? []), image])
    return map
  }, [images])

  const positionOf = useCallback(
    (type: Target['type'], id: string, fallback: Point): Point =>
      drag?.key === `${type}:${id}` ? drag.position : fallback,
    [drag],
  )

  const frameRect = useCallback(
    (g: Generation): Rect | null => {
      if (g.canvas_x == null || g.canvas_y == null) return null
      return { ...positionOf('gen', g.id, { x: g.canvas_x, y: g.canvas_y }), ...frameSize(g.mode) }
    },
    [positionOf],
  )
  const itemRect = useCallback(
    (item: CanvasItem): Rect => ({ ...positionOf('item', item.id, { x: item.x, y: item.y }), width: item.width, height: item.height }),
    [positionOf],
  )

  const allBoxes = useMemo(
    () => [...generations.flatMap(g => frameRect(g) ?? []), ...items.map(itemRect)],
    [generations, items, frameRect, itemRect],
  )

  const visibleArea = useCallback(
    (): Rect => ({
      x: (MARGIN - view.x) / view.scale,
      y: (HEADER_RESERVED - view.y) / view.scale,
      width: Math.max(1, surface.width - MARGIN * 2) / view.scale,
      height: Math.max(1, surface.height - HEADER_RESERVED - PROMPT_RESERVED) / view.scale,
    }),
    [view, surface],
  )

  // ── Realtime: frames, tiles and board items stream in as the edge function and other tabs write them
  useEffect(() => {
    const filter = `brand_id=eq.${brand.id}`
    const channel = supabase
      .channel(`canvas:${brand.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'generations', filter }, ({ new: row }) =>
        setGenerations(prev => upsert(prev, row as Generation, mergeGeneration)),
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'generations', filter }, ({ new: row }) =>
        setGenerations(prev => upsert(prev, row as Generation, mergeGeneration)),
      )
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'images', filter }, ({ new: row }) =>
        setImages(prev => upsert(prev, row as BrandImage)),
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'images', filter }, ({ new: row }) =>
        setImages(prev => upsert(prev, row as BrandImage)),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'canvas_items', filter }, payload => {
        if (payload.eventType === 'DELETE') setItems(prev => prev.filter(i => i.id !== (payload.old as CanvasItem).id))
        else setItems(prev => upsert(prev, payload.new as CanvasItem))
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [brand.id, supabase])

  // ── Signed URLs for private storage objects (bucket policies scope them to the owner)
  useEffect(() => {
    const paths = [...images.map(i => i.storage_path), ...items.flatMap(i => i.storage_path ?? [])]
    const missing = paths.filter(p => !urls[p])
    if (!missing.length) return
    supabase.storage
      .from(BUCKET)
      .createSignedUrls(missing, 60 * 60)
      .then(({ data }) => {
        if (!data) return
        setUrls(prev => ({
          ...prev,
          ...Object.fromEntries(data.filter(d => d.signedUrl && d.path).map(d => [d.path as string, d.signedUrl as string])),
        }))
      })
  }, [images, items, urls, supabase])

  // ── Surface size + wheel zoom (native listener so preventDefault works)
  useEffect(() => {
    const el = surfaceRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setSurface({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(el)
    function onWheel(event: WheelEvent) {
      event.preventDefault()
      const rect = el!.getBoundingClientRect()
      const pivot = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      // Trackpad pinch arrives as ctrl+wheel; plain two-finger scroll pans
      if (!event.ctrlKey && !event.metaKey && Math.abs(event.deltaX) + Math.abs(event.deltaY) < 60 && event.deltaMode === 0) {
        setView(current => ({ ...current, x: current.x - event.deltaX, y: current.y - event.deltaY }))
        return
      }
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015))
      setView(current => zoomedView(current, clamp(current.scale * factor, MIN_SCALE, MAX_SCALE), pivot))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      observer.disconnect()
      el.removeEventListener('wheel', onWheel)
    }
  }, [])

  // ── Auto-placement: new frames land next to the image they came from, or in the visible area
  useEffect(() => {
    if (!surface.width) return
    const unplaced = generations
      .filter(g => g.canvas_x == null && !placingRef.current.has(g.id))
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
    if (!unplaced.length) return

    const obstacles: Rect[] = [...allBoxes]
    const placedRects = new Map<string, Rect>()
    const area = visibleArea()
    for (const g of unplaced) {
      const size = frameSize(g.mode)
      const parentImage = g.parent_image_id ? imagesById.get(g.parent_image_id) : undefined
      const parentGen = parentImage ? generationsById.get(parentImage.generation_id) : undefined
      const parentRect = parentGen ? (placedRects.get(parentGen.id) ?? frameRect(parentGen)) : null
      const anchor = parentRect
        ? { x: parentRect.x + parentRect.width + SPAWN_GAP, y: parentRect.y }
        : { x: area.x + (area.width - size.width) / 2, y: area.y + (area.height - size.height) / 2 }
      const point = findFreePosition(anchor, size, obstacles, parentRect ? undefined : area)
      const rect = { ...point, ...size }
      obstacles.push(rect)
      placedRects.set(g.id, rect)
      placingRef.current.add(g.id)
    }

    setGenerations(prev =>
      prev.map(g => {
        const rect = placedRects.get(g.id)
        return rect ? { ...g, canvas_x: rect.x, canvas_y: rect.y } : g
      }),
    )
    for (const [id, rect] of placedRects) {
      supabase.from('generations').update({ canvas_x: rect.x, canvas_y: rect.y }).eq('id', id).then()
    }
  }, [generations, surface.width, allBoxes, visibleArea, imagesById, generationsById, frameRect, supabase])

  // ── Fit everything once on first paint
  useEffect(() => {
    if (fittedRef.current || !surface.width) return
    if (generations.some(g => g.canvas_x == null)) return
    fittedRef.current = true
    if (allBoxes.length) setView(fitViewToBoxes(allBoxes, surface, INSETS, { min: MIN_SCALE, max: 1 }))
  }, [surface, allBoxes, generations])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setSelection(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // ── Actions
  async function generate(input: { prompt?: string; assetKind?: AssetKind; mode: GenerationMode; parentImageId?: string }) {
    setError(null)
    const { error } = await supabase.functions.invoke('generate', { body: { brandId: brand.id, ...input } })
    if (error) setError(error.message)
  }

  function upscale(image: BrandImage) {
    const g = generationsById.get(image.generation_id)
    generate({ mode: 'upscale', parentImageId: image.id, assetKind: g?.asset_kind })
  }

  function vary(image: BrandImage, prompt?: string) {
    const g = generationsById.get(image.generation_id)
    generate({ mode: 'variation', parentImageId: image.id, assetKind: g?.asset_kind, prompt })
  }

  async function toggleFavorite(image: BrandImage) {
    setImages(prev => prev.map(i => (i.id === image.id ? { ...i, is_favorite: !i.is_favorite } : i)))
    await supabase.from('images').update({ is_favorite: !image.is_favorite }).eq('id', image.id)
  }

  async function deleteGeneration(id: string) {
    setGenerations(prev => prev.filter(g => g.id !== id))
    setImages(prev => prev.filter(i => i.generation_id !== id))
    setSelection(s => (s?.type === 'gen' && s.id === id ? null : s))
    const { error } = await supabase.from('generations').delete().eq('id', id)
    if (error) setError(error.message)
  }

  async function deleteItem(item: CanvasItem) {
    setItems(prev => prev.filter(i => i.id !== item.id))
    setSelection(s => (s?.type === 'item' && s.id === item.id ? null : s))
    await supabase.from('canvas_items').delete().eq('id', item.id)
    if (item.storage_path) await supabase.storage.from(BUCKET).remove([item.storage_path])
  }

  function freeSpot(size: Size): Point {
    const area = visibleArea()
    return findFreePosition(
      { x: area.x + (area.width - size.width) / 2, y: area.y + (area.height - size.height) / 2 },
      size,
      allBoxes,
      area,
    )
  }

  async function addItem(fields: Pick<CanvasItem, 'kind' | 'body' | 'storage_path'>, size: Size) {
    const point = freeSpot(size)
    const { data, error } = await supabase
      .from('canvas_items')
      .insert({ brand_id: brand.id, ...fields, ...point, ...size })
      .select()
      .single()
    if (error) return setError(error.message)
    setItems(prev => upsert(prev, data as CanvasItem))
  }

  // Palettes: from the brief, iterating another palette, or extracted from an image (edge function `palette`)
  async function requestPalette(input: { parentId?: string; imageId?: string; instruction?: string }, anchorRect?: Rect | null) {
    const area = visibleArea()
    const point = anchorRect
      ? findFreePosition({ x: anchorRect.x + anchorRect.width + SPAWN_GAP, y: anchorRect.y }, PALETTE_SIZE, allBoxes)
      : findFreePosition(
          { x: area.x + (area.width - PALETTE_SIZE.width) / 2, y: area.y + (area.height - PALETTE_SIZE.height) / 2 },
          PALETTE_SIZE,
          allBoxes,
          area,
        )
    setError(null)
    setPaletteBusy(true)
    const { data, error } = await supabase.functions.invoke('palette', { body: { brandId: brand.id, ...input, ...point } })
    setPaletteBusy(false)
    if (error) return setError(`Paleta: ${error.message}`)
    if (data?.item) setItems(prev => upsert(prev, data.item as CanvasItem))
  }

  function changeSwatch(item: CanvasItem, index: number, hex: string) {
    const data = (item.data ?? []).map((s, i) => (i === index ? { ...s, hex } : s))
    setItems(prev => prev.map(i => (i.id === item.id ? { ...i, data } : i)))
    clearTimeout(swatchTimers.current.get(item.id))
    swatchTimers.current.set(
      item.id,
      setTimeout(() => supabase.from('canvas_items').update({ data }).eq('id', item.id).then(), 400),
    )
  }

  function paletteText(swatches: Swatch[]) {
    return swatches.map(s => `${s.hex} ${s.role}`.trim()).join(', ').slice(0, 200)
  }

  async function applyPalette(item: CanvasItem) {
    const colors = paletteText(item.data ?? [])
    setBrandColors(colors)
    const { error } = await supabase.from('brands').update({ colors }).eq('id', brand.id)
    if (error) setError(error.message)
  }

  function imageTileRect(image: BrandImage): Rect | null {
    const g = generationsById.get(image.generation_id)
    const rect = g && frameRect(g)
    return g && rect ? tileRect(rect, g.mode, image.position) : null
  }

  async function addReference(file: File) {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'png'
    const path = `${brand.user_id}/${brand.id}/refs/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type })
    if (error) return setError(error.message)
    await addItem({ kind: 'reference', body: file.name, storage_path: path }, REFERENCE_SIZE)
  }

  // ── Gestures: pan the surface, drag frames/items, click to select
  function onSurfacePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    gestureRef.current = {
      kind: 'pan',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: view.x,
      originY: view.y,
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function startMove(event: ReactPointerEvent<HTMLElement>, target: Target, origin: Point, imageId: string | null) {
    if (event.button !== 0) return
    event.stopPropagation()
    gestureRef.current = {
      kind: 'move',
      pointerId: event.pointerId,
      target,
      imageId,
      startX: event.clientX,
      startY: event.clientY,
      originX: origin.x,
      originY: origin.y,
      scale: view.scale,
      position: origin,
      moved: false,
    }
    surfaceRef.current?.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY
    if (!gesture.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
    gesture.moved = true
    if (gesture.kind === 'pan') {
      setView(current => ({ ...current, x: gesture.originX + dx, y: gesture.originY + dy }))
      return
    }
    gesture.position = { x: gesture.originX + dx / gesture.scale, y: gesture.originY + dy / gesture.scale }
    setDrag({ key: `${gesture.target.type}:${gesture.target.id}`, position: gesture.position })
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>, commit: boolean) {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    gestureRef.current = null
    if (gesture.kind === 'pan') {
      if (!gesture.moved) setSelection(null)
      return
    }
    if (!gesture.moved) {
      setSelection({ ...gesture.target, imageId: gesture.imageId })
      return
    }
    setDrag(null)
    if (!commit) return
    const { x, y } = gesture.position
    if (gesture.target.type === 'gen') {
      setGenerations(prev => prev.map(g => (g.id === gesture.target.id ? { ...g, canvas_x: x, canvas_y: y } : g)))
      supabase.from('generations').update({ canvas_x: x, canvas_y: y }).eq('id', gesture.target.id).then()
    } else {
      setItems(prev => prev.map(i => (i.id === gesture.target.id ? { ...i, x, y } : i)))
      supabase.from('canvas_items').update({ x, y }).eq('id', gesture.target.id).then()
    }
  }

  function openMenu(event: ReactMouseEvent, entries: MenuItem[]) {
    event.preventDefault()
    event.stopPropagation()
    const bounds = surfaceRef.current?.getBoundingClientRect()
    if (!bounds) return
    setMenu({
      items: entries,
      position: {
        x: clamp(event.clientX - bounds.left, 8, bounds.width - MENU_W - 8),
        y: clamp(event.clientY - bounds.top, 8, bounds.height - MENU_H - 8),
      },
    })
  }

  function generationMenu(event: ReactMouseEvent, g: Generation, imageId: string | null) {
    const image = imageId ? imagesById.get(imageId) : undefined
    const url = image && urls[image.storage_path]
    const entries: MenuItem[] = []
    if (image) {
      if (g.mode !== 'upscale') entries.push({ id: 'u', label: `Upscale (U${image.position + 1})`, icon: Maximize2, onSelect: () => upscale(image) })
      entries.push(
        { id: 'v', label: `Variar (V${image.position + 1})`, icon: Shuffle, onSelect: () => vary(image) },
        {
          id: 'vp',
          label: 'Variar con prompt…',
          icon: PenLine,
          onSelect: () => setSelection({ type: 'gen', id: g.id, imageId: image.id }),
        },
        {
          id: 'fav',
          label: image.is_favorite ? 'Quitar del kit' : 'Agregar al kit de marca',
          icon: Star,
          onSelect: () => toggleFavorite(image),
          separatorBefore: true,
        },
      )
      entries.push({
        id: 'pal',
        label: 'Extraer paleta',
        icon: Palette,
        onSelect: () => requestPalette({ imageId: image.id }, imageTileRect(image)),
      })
      if (url) entries.push({ id: 'dl', label: 'Descargar', icon: Download, onSelect: () => window.open(url, '_blank') })
    }
    entries.push({ id: 'del', label: 'Eliminar del tablero', icon: Trash2, destructive: true, separatorBefore: true, onSelect: () => deleteGeneration(g.id) })
    openMenu(event, entries)
  }

  // ── Derived render data
  const arrows = generations.flatMap(g => {
    if (!g.parent_image_id) return []
    const parentImage = imagesById.get(g.parent_image_id)
    const parentGen = parentImage && generationsById.get(parentImage.generation_id)
    const from = parentGen && frameRect(parentGen)
    const to = frameRect(g)
    if (!parentImage || !parentGen || !from || !to) return []
    return [{ id: g.id, mode: g.mode, ...arrowBetween(tileRect(from, parentGen.mode, parentImage.position) as Box, to as Box) }]
  })

  const itemsById = new Map(items.map(i => [i.id, i]))
  const paletteArrows = items.flatMap(item => {
    if (item.kind !== 'palette') return []
    const parentItem = item.parent_id ? itemsById.get(item.parent_id) : undefined
    const sourceImage = item.source_image_id ? imagesById.get(item.source_image_id) : undefined
    const from = parentItem ? itemRect(parentItem) : sourceImage ? imageTileRect(sourceImage) : null
    if (!from) return []
    return [{ id: `pal-${item.id}`, mode: 'variation' as const, ...arrowBetween(from as Box, itemRect(item) as Box) }]
  })
  const appliedColors = brandColors ?? ''

  const selectedImage = selection?.imageId ? imagesById.get(selection.imageId) : undefined
  const source: PromptSource | null = selectedImage
    ? {
        imageId: selectedImage.id,
        label: `Opción ${selectedImage.position + 1} · ${generationsById.get(selectedImage.generation_id)?.prompt ?? ''}`,
        url: urls[selectedImage.storage_path],
      }
    : null
  const favorites = images.filter(i => i.is_favorite)
  const summary = [brand.industry, ...(brand.personality ?? []), brand.style].filter(Boolean).join(' · ') || brand.pitch

  function focusGeneration(id: string) {
    const g = generationsById.get(id)
    const rect = g && frameRect(g)
    if (!rect) return
    setView(current => centeredView({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }, Math.max(current.scale, 0.8), surface))
    setSelection({ type: 'gen', id })
  }

  return (
    <div className="relative h-dvh overflow-hidden bg-background">
      <div
        ref={surfaceRef}
        role="region"
        aria-label="Moodboard de la marca"
        className="canvas-grid absolute inset-0 touch-none select-none overflow-hidden"
        onPointerDown={onSurfacePointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={event => onPointerUp(event, true)}
        onPointerCancel={event => onPointerUp(event, false)}
        onContextMenu={event => event.preventDefault()}
        style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${24 * view.scale}px ${24 * view.scale}px` }}
      >
        <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
          <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
            <defs>
              <marker id="canvas-arrowhead" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 0 L 10 5 L 0 10 z" className="fill-primary/70" />
              </marker>
            </defs>
            {[...arrows, ...paletteArrows].map(arrow => (
              <line
                key={arrow.id}
                x1={arrow.x1}
                y1={arrow.y1}
                x2={arrow.x2}
                y2={arrow.y2}
                strokeWidth={1.75}
                strokeDasharray={arrow.mode === 'upscale' ? undefined : '6 5'}
                markerEnd="url(#canvas-arrowhead)"
                className="stroke-primary/60"
              />
            ))}
          </svg>

          {items.map(item =>
            item.kind === 'palette' ? (
              <PaletteCard
                key={item.id}
                item={item}
                position={positionOf('item', item.id, { x: item.x, y: item.y })}
                isSelected={selection?.type === 'item' && selection.id === item.id}
                isApplied={!!appliedColors && appliedColors === paletteText(item.data ?? [])}
                onPointerDown={event => startMove(event, { type: 'item', id: item.id }, { x: item.x, y: item.y }, null)}
                onContextMenu={event =>
                  openMenu(event, [{ id: 'del', label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => deleteItem(item) }])
                }
                onIterate={instruction => requestPalette({ parentId: item.id, instruction }, itemRect(item))}
                onChangeSwatch={(index, hex) => changeSwatch(item, index, hex)}
                onApply={() => applyPalette(item)}
              />
            ) : (
            <ItemCard
              key={item.id}
              item={item}
              url={item.storage_path ? urls[item.storage_path] : undefined}
              position={positionOf('item', item.id, { x: item.x, y: item.y })}
              isSelected={selection?.type === 'item' && selection.id === item.id}
              onPointerDown={event => startMove(event, { type: 'item', id: item.id }, { x: item.x, y: item.y }, null)}
              onContextMenu={event =>
                openMenu(event, [{ id: 'del', label: 'Eliminar', icon: Trash2, destructive: true, onSelect: () => deleteItem(item) }])
              }
            />
            ),
          )}

          {generations.map(g => {
            const rect = frameRect(g)
            if (!rect) return null
            return (
              <GenerationFrame
                key={g.id}
                generation={g}
                images={imagesByGeneration.get(g.id) ?? []}
                urls={urls}
                position={rect}
                isSelected={selection?.type === 'gen' && selection.id === g.id}
                selectedImageId={selection?.imageId ?? null}
                onPointerDown={(event, imageId) =>
                  startMove(event, { type: 'gen', id: g.id }, { x: g.canvas_x ?? 0, y: g.canvas_y ?? 0 }, imageId)
                }
                onContextMenu={(event, imageId) => generationMenu(event, g, imageId)}
                onUpscale={upscale}
                onVary={image => vary(image)}
                onFavorite={toggleFavorite}
              />
            )
          })}
        </div>

        {!generations.length && !items.length && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="max-w-sm space-y-2 text-center">
              <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Moodboard vacío</p>
              <p className="text-balance text-lg">Describí una dirección de marca abajo y generá tu primera grilla de 4 opciones.</p>
              <p className="text-sm text-muted-foreground">Después arrastrá, variá desde la que te guste y sumá notas o referencias.</p>
            </div>
          </div>
        )}
      </div>

      {menu && <ContextMenu items={menu.items} position={menu.position} onClose={() => setMenu(null)} />}

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 p-4">
        <div className="pointer-events-auto flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card/90 px-4 py-2 shadow-sm backdrop-blur">
          <Link href="/brands" className="font-mono text-xs uppercase tracking-widest text-muted-foreground hover:text-foreground">
            BrandForge
          </Link>
          <span aria-hidden="true" className="h-4 w-px bg-border" />
          <h1 className="text-sm font-medium">{brand.name}</h1>
          {summary && <p className="hidden max-w-xs truncate text-xs text-muted-foreground lg:block">{summary}</p>}
          <Link href={`/brands/${brand.id}/edit`} className="rounded-md border px-2 py-0.5 text-xs hover:border-primary">
            Editar brief
          </Link>
        </div>
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card/90 px-2 py-1.5 shadow-sm backdrop-blur">
            <span className="px-2 font-mono text-xs text-muted-foreground">
              {generations.length} frames · {items.length} items
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setView(fitViewToBoxes(allBoxes, surface, INSETS, { min: MIN_SCALE, max: 1 }))}
            >
              Centrar todo
            </Button>
            <Button size="sm" variant={kitOpen ? 'default' : 'outline'} onClick={() => setKitOpen(open => !open)}>
              <Star /> Kit {favorites.length > 0 && `(${favorites.length})`}
            </Button>
          </div>
          {kitOpen && (
            <aside aria-label="Kit de marca" className="w-72 rounded-lg border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
              <h2 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Kit de marca</h2>
              {favorites.length ? (
                <div className="grid grid-cols-3 gap-2">
                  {favorites.map(image =>
                    urls[image.storage_path] ? (
                      <button
                        key={image.id}
                        type="button"
                        title="Ir al frame"
                        onClick={() => focusGeneration(image.generation_id)}
                        className="overflow-hidden rounded-md border hover:border-primary"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={urls[image.storage_path]} alt="Asset del kit" className="aspect-square w-full object-cover" />
                      </button>
                    ) : null,
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Marcá opciones con ★ para armar el kit.</p>
              )}
            </aside>
          )}
        </div>
      </header>

      {paletteBusy && (
        <div role="status" className="absolute left-1/2 top-20 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm shadow-sm">
          <span className="size-2 animate-ping rounded-full bg-primary" /> Generando paleta…
        </div>
      )}

      {error && (
        <button
          type="button"
          onClick={() => setError(null)}
          className="absolute left-1/2 top-20 z-30 -translate-x-1/2 rounded-full border border-destructive/30 bg-card px-4 py-2 text-sm text-destructive shadow-sm"
        >
          {error}
        </button>
      )}

      <div className={cn('absolute bottom-4 right-4 z-10 hidden items-end gap-2 md:flex')}>
        <CanvasZoomControls
          scale={view.scale}
          canZoomIn={view.scale < MAX_SCALE}
          canZoomOut={view.scale > MIN_SCALE}
          onZoomIn={() => setView(c => zoomedView(c, clamp(c.scale * ZOOM_STEP, MIN_SCALE, MAX_SCALE), { x: surface.width / 2, y: surface.height / 2 }))}
          onZoomOut={() => setView(c => zoomedView(c, clamp(c.scale / ZOOM_STEP, MIN_SCALE, MAX_SCALE), { x: surface.width / 2, y: surface.height / 2 }))}
        />
        <CanvasMinimap boxes={allBoxes} view={view} surface={surface} onNavigate={point => setView(c => centeredView(point, c.scale, surface))} />
      </div>

      <PromptBar
        source={source}
        onClearSource={() => setSelection(null)}
        onGenerate={async (prompt, assetKind) => {
          if (selectedImage) await vary(selectedImage, prompt || undefined)
          else await generate({ prompt, assetKind, mode: 'grid' })
        }}
        onAddNote={body => addItem({ kind: 'note', body, storage_path: null }, NOTE_SIZE)}
        onAddReference={addReference}
        onAddPalette={instruction => requestPalette({ instruction })}
        paletteBusy={paletteBusy}
      />
    </div>
  )
}
