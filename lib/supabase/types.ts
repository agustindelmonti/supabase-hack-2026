// Hand-written to match supabase/migrations; regenerate with `supabase gen types typescript`.
export type AssetKind = 'logo' | 'icon' | 'pattern' | 'mockup' | 'social'
export type GenerationMode = 'grid' | 'variation' | 'upscale'
export type GenerationStatus = 'pending' | 'done' | 'failed'

type Table<Row, Required extends keyof Row> = {
  Row: Row
  Insert: Partial<Row> & Pick<Row, Required>
  Update: Partial<Row>
  Relationships: []
}

export type Brand = {
  id: string
  user_id: string
  name: string
  pitch: string | null
  style: string | null
  industry: string | null
  audience: string | null
  personality: string[]
  colors: string | null
  avoid: string | null
  is_public: boolean
  created_at: string
}

export type Generation = {
  id: string
  brand_id: string
  user_id: string
  prompt: string
  asset_kind: AssetKind
  mode: GenerationMode
  parent_image_id: string | null
  model: string
  status: GenerationStatus
  error: string | null
  canvas_x: number | null
  canvas_y: number | null
  created_at: string
}

export type CanvasItemKind = 'note' | 'reference' | 'palette'
export type Swatch = { name: string; hex: string; role: string }

export type CanvasItem = {
  id: string
  brand_id: string
  user_id: string
  kind: CanvasItemKind
  body: string | null
  storage_path: string | null
  data: Swatch[] | null
  parent_id: string | null
  source_image_id: string | null
  x: number
  y: number
  width: number
  height: number
  created_at: string
}

export type BrandImage = {
  id: string
  generation_id: string
  brand_id: string
  user_id: string
  position: number
  storage_path: string
  is_favorite: boolean
  created_at: string
}

export type Database = {
  public: {
    Tables: {
      brands: Table<Brand, 'name'>
      generations: Table<Generation, 'brand_id' | 'prompt' | 'model'>
      images: Table<BrandImage, 'generation_id' | 'brand_id' | 'position' | 'storage_path'>
      canvas_items: Table<CanvasItem, 'brand_id' | 'kind'>
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: {
      asset_kind: AssetKind
      generation_mode: GenerationMode
      generation_status: GenerationStatus
      canvas_item_kind: CanvasItemKind
    }
    CompositeTypes: Record<string, never>
  }
}
