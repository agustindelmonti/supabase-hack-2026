export type AssetKind = 'logo' | 'icon' | 'pattern' | 'mockup' | 'social'
export type Mode = 'grid' | 'variation' | 'upscale'

type Brand = {
  name: string
  pitch: string | null
  style: string | null
  industry?: string | null
  audience?: string | null
  personality?: string[] | null
  colors?: string | null
  avoid?: string | null
}

const KIND_TEMPLATES: Record<AssetKind, string> = {
  logo: 'A distinctive, minimal logo mark for a startup. Flat vector, centered on a plain background, no mockup, no extra text except the brand name if it helps.',
  icon: 'A square app icon for a startup, bold simple shape, rounded-square container, flat colors, readable at 32px.',
  pattern: 'A seamless brand pattern / texture made from simple geometric shapes, suitable for backgrounds and packaging.',
  mockup: 'A realistic brand mockup: business card, tote bag and phone screen showing the brand identity, studio lighting.',
  social: 'A social media launch post graphic for the brand, bold headline area, brand colors, clean layout.',
}

export function buildPrompt(brand: Brand, kind: AssetKind, userPrompt: string, mode: Mode) {
  if (mode === 'upscale') {
    return `Recreate this exact image at higher resolution with crisp edges and more detail. Keep composition, colors and shapes identical.`
  }
  const parts = [
    KIND_TEMPLATES[kind],
    `Brand name: "${brand.name}".`,
    brand.industry ? `Industry: ${brand.industry}.` : '',
    brand.pitch ? `What the startup does: ${brand.pitch}.` : '',
    brand.audience ? `Target audience: ${brand.audience}. The design must appeal to them.` : '',
    brand.personality?.length ? `Brand personality: ${brand.personality.join(', ')}.` : '',
    brand.style ? `Visual style: ${brand.style}.` : '',
    brand.colors ? `Color direction: ${brand.colors}.` : '',
    brand.avoid ? `Avoid: ${brand.avoid}.` : '',
    `Direction: ${userPrompt}.`,
  ]
  if (mode === 'variation') {
    parts.unshift('Create a fresh variation of the reference image. Keep its core idea but explore a different execution.')
  }
  return parts.filter(Boolean).join(' ')
}
