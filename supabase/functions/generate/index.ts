// Generates a Midjourney-style 2x2 grid (or one upscale) for a brand.
// Runs as the calling user: every insert and upload goes through RLS / storage policies.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { generateImage } from 'npm:ai@7'
import { corsHeaders, json } from '../_shared/cors.ts'
import { buildPrompt, type AssetKind, type Mode } from '../_shared/prompts.ts'

const GRID_MODEL = Deno.env.get('GRID_MODEL') ?? 'recraft/recraft-v4.1'
const EDIT_MODEL = Deno.env.get('EDIT_MODEL') ?? 'bfl/flux-2-pro'
const BUCKET = 'brand-assets'
const KINDS: AssetKind[] = ['logo', 'icon', 'pattern', 'mockup', 'social']
const MODES: Mode[] = ['grid', 'variation', 'upscale']

type Body = {
  brandId: string
  prompt?: string
  assetKind?: AssetKind
  mode?: Mode
  parentImageId?: string | null
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Unauthorized' }, 401)

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const token = authHeader.replace('Bearer ', '')
  const { data: claims, error: authError } = await supabase.auth.getClaims(token)
  const userId = claims?.claims?.sub
  if (authError || !userId) return json({ error: 'Unauthorized' }, 401)

  const body = (await req.json().catch(() => null)) as Body | null
  const mode: Mode = body?.mode ?? 'grid'
  const assetKind: AssetKind = body?.assetKind ?? 'logo'
  const userPrompt = (body?.prompt ?? '').trim().slice(0, 1000)
  if (!body?.brandId || !MODES.includes(mode) || !KINDS.includes(assetKind)) return json({ error: 'Invalid request' }, 400)
  if (mode !== 'grid' && !body.parentImageId) return json({ error: 'parentImageId required' }, 400)
  if (mode === 'grid' && !userPrompt) return json({ error: 'prompt required' }, 400)

  // RLS: only returns the brand if the caller owns it
  const { data: brand } = await supabase.from('brands').select('id, name, pitch, style, industry, audience, personality, colors, avoid').eq('id', body.brandId).single()
  if (!brand) return json({ error: 'Brand not found' }, 404)

  let reference: Uint8Array | undefined
  let parentPrompt = userPrompt
  if (body.parentImageId) {
    const { data: parent } = await supabase
      .from('images')
      .select('storage_path, generations(prompt, asset_kind)')
      .eq('id', body.parentImageId)
      .single()
    if (!parent) return json({ error: 'Parent image not found' }, 404)
    const { data: blob } = await supabase.storage.from(BUCKET).download(parent.storage_path)
    if (!blob) return json({ error: 'Parent image missing' }, 404)
    reference = new Uint8Array(await blob.arrayBuffer())
    // deno-lint-ignore no-explicit-any
    parentPrompt = userPrompt || ((parent as any).generations?.prompt ?? '')
  }

  const model = mode === 'grid' ? GRID_MODEL : EDIT_MODEL
  const { data: generation, error: insertError } = await supabase
    .from('generations')
    .insert({
      brand_id: brand.id,
      user_id: userId,
      prompt: parentPrompt || 'variation',
      asset_kind: assetKind,
      mode,
      parent_image_id: body.parentImageId ?? null,
      model,
    })
    .select('id')
    .single()
  if (insertError || !generation) return json({ error: insertError?.message ?? 'Insert failed' }, 500)

  const fullPrompt = buildPrompt(brand, assetKind, parentPrompt, mode)
  const count = mode === 'upscale' ? 1 : 4

  const work = async () => {
    const results = await Promise.allSettled(
      Array.from({ length: count }, async (_, position) => {
        const { image } = await generateImage({
          model,
          prompt: reference ? { text: fullPrompt, images: [reference] } : fullPrompt,
          ...(mode === 'upscale' ? { size: '2048x2048' as const } : { aspectRatio: '1:1' as const }),
        })
        const ext = (image.mediaType ?? 'image/png').split('/')[1].replace('svg+xml', 'svg')
        const path = `${userId}/${brand.id}/${generation.id}/${position}.${ext}`
        const { error: upErr } = await supabase.storage
          .from(BUCKET)
          .upload(path, image.uint8Array, { contentType: image.mediaType ?? 'image/png', upsert: true })
        if (upErr) throw upErr
        const { error: imgErr } = await supabase.from('images').insert({
          generation_id: generation.id,
          brand_id: brand.id,
          user_id: userId,
          position,
          storage_path: path,
        })
        if (imgErr) throw imgErr
      }),
    )
    const failures = results.filter(r => r.status === 'rejected') as PromiseRejectedResult[]
    failures.forEach(f => console.error('generation failed', f.reason))
    await supabase
      .from('generations')
      .update({
        status: failures.length === count ? 'failed' : 'done',
        error: failures.length ? String(failures[0].reason?.message ?? failures[0].reason) : null,
      })
      .eq('id', generation.id)
  }

  // Respond right away; the grid fills in over Realtime as each image lands.
  // deno-lint-ignore no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime
  if (runtime?.waitUntil) runtime.waitUntil(work())
  else await work()

  return json({ generationId: generation.id }, 202)
})
