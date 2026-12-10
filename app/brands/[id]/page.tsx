import { notFound } from 'next/navigation'
import { BrandCanvas } from '@/components/canvas/brand-canvas'
import { createClient } from '@/lib/supabase/server'

export default async function BrandStudioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: brand } = await supabase.from('brands').select('*').eq('id', id).single()
  if (!brand) notFound()

  const [{ data: generations }, { data: images }, { data: items }] = await Promise.all([
    supabase.from('generations').select('*').eq('brand_id', id).order('created_at', { ascending: true }).limit(200),
    supabase.from('images').select('*').eq('brand_id', id),
    supabase.from('canvas_items').select('*').eq('brand_id', id),
  ])

  return (
    <BrandCanvas brand={brand} initialGenerations={generations ?? []} initialImages={images ?? []} initialItems={items ?? []} />
  )
}
