// Creates a brand color palette on the moodboard: from the brief, iterating a previous palette,
// or extracted from a generated image (vision). Runs as the caller: inserts go through RLS.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { generateText } from 'npm:ai@7'
import { corsHeaders, json } from '../_shared/cors.ts'

const MODEL = Deno.env.get('PALETTE_MODEL') ?? 'google/gemini-3-flash'
const BUCKET = 'brand-assets'

type Swatch = { name: string; hex: string; role: string }
type Body = { brandId: string; parentId?: string; imageId?: string; instruction?: string; x?: number; y?: number }

function parseSwatches(text: string): Swatch[] {
  const match = text.match(/\[[\s\S]*\]/)
  if (!match) throw new Error('El modelo no devolvió una paleta')
  const raw = JSON.parse(match[0]) as Partial<Swatch>[]
  const swatches = raw
    .filter(s => typeof s.hex === 'string' && /^#?[0-9a-f]{6}$/i.test(s.hex))
    .slice(0, 6)
    .map(s => ({
      name: String(s.name ?? '').slice(0, 30) || 'Color',
      hex: (s.hex!.startsWith('#') ? s.hex! : `#${s.hex}`).toUpperCase(),
      role: String(s.role ?? '').slice(0, 20),
    }))
  if (swatches.length < 3) throw new Error('Paleta inválida')
  return swatches
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Unauthorized' }, 401)
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: claims } = await supabase.auth.getClaims(authHeader.replace('Bearer ', ''))
  const userId = claims?.claims?.sub
  if (!userId) return json({ error: 'Unauthorized' }, 401)

  const body = (await req.json().catch(() => null)) as Body | null
  if (!body?.brandId) return json({ error: 'brandId required' }, 400)
  const instruction = (body.instruction ?? '').trim().slice(0, 300)

  // RLS: only the owner's brand comes back
  const { data: brand } = await supabase.from('brands').select('*').eq('id', body.brandId).single()
  if (!brand) return json({ error: 'Brand not found' }, 404)

  const brief = [
    `Marca: ${brand.name}`,
    brand.pitch && `Qué hace: ${brand.pitch}`,
    brand.industry && `Rubro: ${brand.industry}`,
    brand.audience && `Audiencia: ${brand.audience}`,
    brand.personality?.length && `Personalidad: ${brand.personality.join(', ')}`,
    brand.style && `Estilo: ${brand.style}`,
    brand.colors && `Colores preferidos: ${brand.colors}`,
    brand.avoid && `Evitar: ${brand.avoid}`,
  ]
    .filter(Boolean)
    .join('\n')

  let parent: { data: Swatch[] } | null = null
  if (body.parentId) {
    const { data } = await supabase.from('canvas_items').select('data').eq('id', body.parentId).single()
    parent = data as { data: Swatch[] } | null
  }

  let image: Uint8Array | undefined
  if (body.imageId) {
    const { data: row } = await supabase.from('images').select('storage_path').eq('id', body.imageId).single()
    if (!row) return json({ error: 'Image not found' }, 404)
    const { data: blob } = await supabase.storage.from(BUCKET).download(row.storage_path)
    if (blob) image = new Uint8Array(await blob.arrayBuffer())
  }

  const task = image
    ? 'Extraé de la imagen adjunta una paleta de marca de 5 colores, fiel a lo que se ve.'
    : parent
      ? `Iterá esta paleta existente: ${JSON.stringify(parent.data)}. Cambio pedido: ${instruction || 'una alternativa distinta pero coherente con la marca'}.`
      : `Proponé una paleta de marca de 5 colores. ${instruction}`

  const prompt = `${brief}\n\n${task}\nRoles: Primario, Secundario, Acento, Fondo, Texto. Nombres de color cortos y evocadores en español. Garantizá contraste legible entre Texto y Fondo.\nRespondé SOLO un array JSON: [{"name":"...","hex":"#RRGGBB","role":"..."}]`

  try {
    const { text } = await generateText({
      model: MODEL,
      messages: [
        {
          role: 'user',
          content: image
            ? [{ type: 'text', text: prompt }, { type: 'image', image }]
            : prompt,
        },
      ],
    })
    const swatches = parseSwatches(text)
    const { data: item, error } = await supabase
      .from('canvas_items')
      .insert({
        brand_id: brand.id,
        user_id: userId,
        kind: 'palette',
        body: instruction || (image ? 'Extraída de imagen' : parent ? 'Iteración' : 'Desde el brief'),
        data: swatches,
        parent_id: body.parentId ?? null,
        source_image_id: body.imageId ?? null,
        x: body.x ?? 0,
        y: body.y ?? 0,
        width: 420,
        height: 250,
      })
      .select()
      .single()
    if (error) throw error
    return json({ item })
  } catch (e) {
    console.error(e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
