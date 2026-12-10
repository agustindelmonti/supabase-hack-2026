'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

const MAX_TRAITS = 3

function readBrand(formData: FormData) {
  const text = (key: string) => String(formData.get(key) ?? '').trim() || null
  return {
    name: String(formData.get('name') ?? '').trim(),
    industry: text('industry'),
    pitch: text('pitch'),
    audience: text('audience'),
    personality: formData.getAll('personality').map(String).filter(Boolean).slice(0, MAX_TRAITS),
    style: text('style'),
    colors: text('colors'),
    avoid: text('avoid'),
  }
}

export async function createBrand(formData: FormData) {
  const brand = readBrand(formData)
  if (!brand.name) throw new Error('El nombre es obligatorio')
  const supabase = await createClient()
  const { data, error } = await supabase.from('brands').insert(brand).select('id').single()
  if (error) throw new Error(error.message)
  redirect(`/brands/${data.id}`)
}

// RLS ("brands: owner all") guarantees only the owner can update
export async function updateBrand(id: string, formData: FormData) {
  const brand = readBrand(formData)
  if (!brand.name) throw new Error('El nombre es obligatorio')
  const supabase = await createClient()
  const { error } = await supabase.from('brands').update(brand).eq('id', id)
  if (error) throw new Error(error.message)
  redirect(`/brands/${id}`)
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
