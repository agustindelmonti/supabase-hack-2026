import { notFound } from 'next/navigation'
import { BrandWizard } from '@/components/onboarding/brand-wizard'
import { createClient } from '@/lib/supabase/server'
import { updateBrand } from '../../actions'

export default async function EditBrandPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: brand } = await supabase.from('brands').select('*').eq('id', id).single()
  if (!brand) notFound()

  return (
    <BrandWizard
      action={updateBrand.bind(null, id)}
      submitLabel="Guardar brief"
      cancelHref={`/brands/${id}`}
      initial={{
        name: brand.name,
        industry: brand.industry ?? '',
        pitch: brand.pitch ?? '',
        audience: brand.audience ?? '',
        personality: brand.personality ?? [],
        style: brand.style ?? '',
        colors: brand.colors ?? '',
        avoid: brand.avoid ?? '',
      }}
    />
  )
}
