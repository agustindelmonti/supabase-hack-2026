import { BrandWizard } from '@/components/onboarding/brand-wizard'
import { createBrand } from '../actions'

export default function NewBrandPage() {
  return <BrandWizard action={createBrand} />
}
