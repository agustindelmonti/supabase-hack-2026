'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { AssetKind, Brand, BrandImage, Generation, GenerationMode } from '@/lib/supabase/types'
import { GenerationCard } from './generation-card'
import { PromptBar } from './prompt-bar'

type Props = { brand: Brand; initialGenerations: Generation[]; initialImages: BrandImage[] }

export function Studio({ brand, initialGenerations, initialImages }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const [generations, setGenerations] = useState(initialGenerations)
  const [images, setImages] = useState(initialImages)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  // Realtime: jobs and images for this brand stream in as the edge function produces them
  useEffect(() => {
    const channel = supabase
      .channel(`brand:${brand.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'generations', filter: `brand_id=eq.${brand.id}` }, payload => {
        const row = payload.new as Generation
        setGenerations(prev => {
          const rest = prev.filter(g => g.id !== row.id)
          return [row, ...rest].sort((a, b) => b.created_at.localeCompare(a.created_at))
        })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'images', filter: `brand_id=eq.${brand.id}` }, payload => {
        const row = payload.new as BrandImage
        setImages(prev => [...prev.filter(i => i.id !== row.id), row])
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [brand.id, supabase])

  // Signed URLs for private storage objects (bucket policies scope them to the owner)
  useEffect(() => {
    const missing = images.filter(i => !urls[i.storage_path]).map(i => i.storage_path)
    if (!missing.length) return
    supabase.storage
      .from('brand-assets')
      .createSignedUrls(missing, 60 * 60)
      .then(({ data }) => {
        if (!data) return
        setUrls(prev => ({ ...prev, ...Object.fromEntries(data.filter(d => d.signedUrl && d.path).map(d => [d.path as string, d.signedUrl as string])) }))
      })
  }, [images, urls, supabase])

  async function generate(input: { prompt?: string; assetKind?: AssetKind; mode: GenerationMode; parentImageId?: string }) {
    setError(null)
    const { error } = await supabase.functions.invoke('generate', { body: { brandId: brand.id, ...input } })
    if (error) setError(error.message)
  }

  async function toggleFavorite(image: BrandImage) {
    setImages(prev => prev.map(i => (i.id === image.id ? { ...i, is_favorite: !i.is_favorite } : i)))
    await supabase.from('images').update({ is_favorite: !image.is_favorite }).eq('id', image.id)
  }

  const favorites = images.filter(i => i.is_favorite)

  return (
    <div className="min-h-dvh pb-48">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-background/80 px-6 py-3 backdrop-blur">
        <div>
          <Link href="/brands" className="text-xs text-muted-foreground hover:underline">← Marcas</Link>
          <h1 className="text-lg font-semibold">{brand.name}</h1>
        </div>
        <div className="flex items-center gap-3">
          <p className="hidden max-w-md truncate text-sm text-muted-foreground sm:block">
            {[brand.industry, ...(brand.personality ?? []), brand.style].filter(Boolean).join(' · ') || brand.pitch}
          </p>
          <Link href={`/brands/${brand.id}/edit`} className="rounded-md border px-2.5 py-1 text-xs hover:border-primary">
            Editar brief
          </Link>
        </div>
      </header>

      {favorites.length > 0 && (
        <section className="border-b px-6 py-4">
          <h2 className="mb-2 font-mono text-xs uppercase tracking-wider text-muted-foreground">Kit de marca</h2>
          <div className="flex gap-3 overflow-x-auto">
            {favorites.map(image =>
              urls[image.storage_path] ? (
                <a key={image.id} href={urls[image.storage_path]} download target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urls[image.storage_path]} alt="Asset favorito" className="size-24 shrink-0 rounded-lg border object-cover" />
                </a>
              ) : null,
            )}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-3xl space-y-8 p-6">
        {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        {generations.map(generation => (
          <GenerationCard
            key={generation.id}
            generation={generation}
            images={images.filter(i => i.generation_id === generation.id).sort((a, b) => a.position - b.position)}
            urls={urls}
            onUpscale={image => generate({ mode: 'upscale', parentImageId: image.id, assetKind: generation.asset_kind })}
            onVary={image => generate({ mode: 'variation', parentImageId: image.id, assetKind: generation.asset_kind })}
            onFavorite={toggleFavorite}
          />
        ))}
        {!generations.length && (
          <p className="py-24 text-center text-muted-foreground">Describí una dirección de marca y generá tu primera grilla.</p>
        )}
      </section>

      <PromptBar onGenerate={(prompt, assetKind) => generate({ prompt, assetKind, mode: 'grid' })} />
    </div>
  )
}
