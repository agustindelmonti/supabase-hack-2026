import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/server'
import { signOut } from './actions'

export default async function BrandsPage() {
  const supabase = await createClient()
  const { data: brands } = await supabase.from('brands').select('*').order('created_at', { ascending: false })

  return (
    <main className="mx-auto max-w-4xl space-y-8 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Tus marcas</h1>
        <form action={signOut}>
          <Button variant="ghost" size="sm" type="submit">Salir</Button>
        </form>
      </header>

      <Link
        href="/brands/new"
        className="group flex items-center justify-between rounded-xl border border-dashed bg-card p-5 transition hover:border-primary"
      >
        <div>
          <p className="font-medium">Nueva marca</p>
          <p className="text-sm text-muted-foreground">Un brief de 1 minuto: nombre, qué hace, a quién le habla y su personalidad.</p>
        </div>
        <span className="text-2xl text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary">→</span>
      </Link>

      <ul className="grid gap-3 sm:grid-cols-2">
        {brands?.map(brand => (
          <li key={brand.id}>
            <Link href={`/brands/${brand.id}`} className="block rounded-xl border bg-card p-4 transition hover:border-primary">
              <p className="font-medium">{brand.name}</p>
              <p className="line-clamp-2 text-sm text-muted-foreground">{brand.pitch ?? 'Sin descripción'}</p>
              <p className="mt-2 font-mono text-xs uppercase tracking-wider text-primary">
                {[brand.industry, ...(brand.personality ?? []), brand.style].filter(Boolean).join(' · ')}
              </p>
            </Link>
          </li>
        ))}
        {!brands?.length && <p className="text-sm text-muted-foreground">Creá tu primera marca para empezar a generar.</p>}
      </ul>
    </main>
  )
}
