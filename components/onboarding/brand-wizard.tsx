'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DictationButton } from '@/components/ui/dictation'
import { cn } from '@/lib/utils'

export type BrandDraft = {
  name: string
  industry: string
  pitch: string
  audience: string
  personality: string[]
  style: string
  colors: string
  avoid: string
}

const EMPTY: BrandDraft = { name: '', industry: '', pitch: '', audience: '', personality: [], style: '', colors: '', avoid: '' }

const INDUSTRIES = ['Fintech', 'Salud', 'Educación', 'Food & bev', 'IA / Dev tools', 'E-commerce', 'Moda', 'Climate', 'Gaming']
const AUDIENCES = ['Gen Z', 'Developers', 'Pymes', 'Familias', 'Ejecutivos', 'Creadores de contenido']
const PERSONALITIES = ['Audaz', 'Cercana', 'Premium', 'Lúdica', 'Confiable', 'Rebelde', 'Minimalista', 'Cálida', 'Técnica', 'Irreverente']
const STYLES = ['Geométrico', 'Retro 70s', 'Brutalista', 'Hand-drawn', 'Swiss', 'Y2K', 'Orgánico', 'Monoline']
const PALETTES: { label: string; value: string; swatch: string[] }[] = [
  { label: 'Mate & tierra', value: 'verde yerba, terracota y crema', swatch: ['#4d6b2f', '#c8643b', '#f3e9d2'] },
  { label: 'Eléctrica', value: 'azul eléctrico, violeta y negro', swatch: ['#2d5bff', '#8b3dff', '#111111'] },
  { label: 'Pastel', value: 'pasteles suaves: lavanda, menta y durazno', swatch: ['#c9b8f5', '#b6ecd4', '#ffd3b8'] },
  { label: 'Mono', value: 'blanco y negro, alto contraste', swatch: ['#0a0a0a', '#7a7a7a', '#fafafa'] },
  { label: 'Sunset', value: 'naranja, rosa fucsia y amarillo', swatch: ['#ff7a1a', '#ff3d8b', '#ffd23f'] },
]

// Ready-made briefs to demo the use cases in one click
const EXAMPLES: BrandDraft[] = [
  {
    name: 'Mate.ai',
    industry: 'IA / Dev tools',
    pitch: 'Un copiloto de IA para devs que arma la ronda de mate según quién está en la daily.',
    audience: 'Developers, equipos remotos de LatAm',
    personality: ['Cercana', 'Lúdica', 'Técnica'],
    style: 'Geométrico',
    colors: 'verde yerba, terracota y crema',
    avoid: 'Robots, cerebros y circuitos genéricos de IA',
  },
  {
    name: 'Tango Pay',
    industry: 'Fintech',
    pitch: 'Pagos entre amigos que se dividen solos: cada gasto baila hasta quedar saldado.',
    audience: 'Gen Z, grupos de amigos que viajan',
    personality: ['Audaz', 'Confiable', 'Irreverente'],
    style: 'Swiss',
    colors: 'azul eléctrico, violeta y negro',
    avoid: 'Monedas, chanchitos y verdes de banco tradicional',
  },
  {
    name: 'Huerta Club',
    industry: 'Food & bev',
    pitch: 'Cajas semanales de verdura agroecológica de productores a 50 km de tu casa.',
    audience: 'Familias, Pymes gastronómicas',
    personality: ['Cálida', 'Cercana', 'Confiable'],
    style: 'Hand-drawn',
    colors: 'verde yerba, terracota y crema',
    avoid: 'Hojitas verdes clichés y stock photos de ensaladas',
  },
]

const STEPS = [
  { key: 'identity', title: '¿Cómo se llama?', hint: 'El nombre y el rubro anclan todo lo que generemos.' },
  { key: 'purpose', title: '¿Qué hace y para quién?', hint: 'La IA diseña distinto para un banco que para una app de memes.' },
  { key: 'personality', title: '¿Qué personalidad tiene?', hint: 'Elegí hasta 3 rasgos y una dirección visual.' },
  { key: 'visual', title: 'Colores y límites', hint: 'Opcional, pero ayuda a que la grilla salga on-brand.' },
] as const

const MAX_TRAITS = 3

type Props = {
  action: (formData: FormData) => Promise<void>
  initial?: Partial<BrandDraft>
  submitLabel?: string
  cancelHref?: string
}

export function BrandWizard({ action, initial, submitLabel = 'Forjar marca', cancelHref = '/brands' }: Props) {
  const [draft, setDraft] = useState<BrandDraft>({ ...EMPTY, ...initial })
  const [step, setStep] = useState(0)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const set = <K extends keyof BrandDraft>(key: K, value: BrandDraft[K]) => setDraft(d => ({ ...d, [key]: value }))
  const toggleTrait = (trait: string) =>
    setDraft(d => ({
      ...d,
      personality: d.personality.includes(trait)
        ? d.personality.filter(t => t !== trait)
        : d.personality.length < MAX_TRAITS
          ? [...d.personality, trait]
          : d.personality,
    }))

  const canAdvance = step === 0 ? draft.name.trim().length > 0 : step === 1 ? draft.pitch.trim().length > 0 : true
  const isLast = step === STEPS.length - 1

  function submit() {
    setError(null)
    const fd = new FormData()
    for (const [k, v] of Object.entries(draft)) {
      if (Array.isArray(v)) v.forEach(item => fd.append(k, item))
      else fd.set(k, v)
    }
    startTransition(async () => {
      try {
        await action(fd)
      } catch (e) {
        // redirect() throws a control-flow error that Next handles; only surface real failures
        if (e instanceof Error && !e.message.includes('NEXT_REDIRECT')) setError(e.message)
        else throw e
      }
    })
  }

  function next() {
    if (!canAdvance || pending) return
    if (isLast) submit()
    else setStep(s => s + 1)
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_440px]">
      <section className="flex flex-col px-6 py-8 sm:px-12">
        <header className="flex items-center justify-between">
          <Link href={cancelHref} className="text-sm text-muted-foreground hover:text-foreground">
            ← Cancelar
          </Link>
          <ol className="flex items-center gap-1.5" aria-label="Progreso">
            {STEPS.map((s, i) => (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => i < step && setStep(i)}
                  aria-label={`Paso ${i + 1}: ${s.title}`}
                  aria-current={i === step ? 'step' : undefined}
                  className={cn(
                    'block h-1.5 rounded-full transition-all',
                    i === step ? 'w-8 bg-primary' : i < step ? 'w-4 cursor-pointer bg-primary/50' : 'w-4 bg-border',
                  )}
                />
              </li>
            ))}
          </ol>
        </header>

        <form
          className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-8 py-12"
          onSubmit={e => {
            e.preventDefault()
            next()
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              next()
            }
          }}
        >
          <div key={step} className="animate-in fade-in slide-in-from-bottom-2 space-y-8 duration-300">
            <div className="space-y-2">
              <p className="font-mono text-xs uppercase tracking-widest text-primary">
                Paso {step + 1} de {STEPS.length}
              </p>
              <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{STEPS[step].title}</h1>
              <p className="text-muted-foreground">{STEPS[step].hint}</p>
            </div>

            {step === 0 && (
              <div className="space-y-6">
                {!initial?.name && (
                  <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <span>¿Querés ver cómo funciona? Probá con</span>
                    {EXAMPLES.map(ex => (
                      <button
                        key={ex.name}
                        type="button"
                        onClick={() => {
                          setDraft(ex)
                          setStep(STEPS.length - 1)
                        }}
                        className="rounded-full border border-dashed px-2.5 py-1 text-foreground transition hover:border-primary hover:text-primary"
                      >
                        {ex.name}
                      </button>
                    ))}
                  </div>
                )}
                <Field label="Nombre de la marca">
                  <input
                    autoFocus
                    required
                    maxLength={80}
                    value={draft.name}
                    onChange={e => set('name', e.target.value)}
                    placeholder="Mate.ai"
                    className="w-full border-b-2 border-border bg-transparent pb-2 text-3xl font-semibold tracking-tight outline-none transition-colors placeholder:text-muted-foreground/40 focus:border-primary"
                  />
                </Field>
                <Field label="Rubro">
                  <Chips options={INDUSTRIES} selected={[draft.industry]} onToggle={v => set('industry', draft.industry === v ? '' : v)} />
                  <TextInput value={draft.industry} onChange={v => set('industry', v)} placeholder="u otro: agtech, legaltech…" maxLength={80} />
                </Field>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-6">
                <Field label="¿Qué hace?" hint="Una o dos oraciones, como se lo contarías a un amigo.">
                  <TextArea
                    autoFocus
                    value={draft.pitch}
                    onChange={v => set('pitch', v)}
                    maxLength={500}
                    placeholder="Un asistente que arma la ronda de mate perfecta según quién está en la oficina."
                  />
                </Field>
                <Field label="¿A quién le habla?">
                  <Chips
                    options={AUDIENCES}
                    selected={AUDIENCES.filter(a => draft.audience.includes(a))}
                    onToggle={v =>
                      set(
                        'audience',
                        draft.audience.includes(v)
                          ? draft.audience.replace(v, '').replace(/^[,\s]+|[,\s]+$/g, '').replace(/,\s*,/g, ',')
                          : [draft.audience.trim(), v].filter(Boolean).join(', '),
                      )
                    }
                  />
                  <TextInput value={draft.audience} onChange={v => set('audience', v)} placeholder="Equipos remotos de 25 a 35 años que extrañan la oficina" maxLength={300} />
                </Field>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <Field label={`Personalidad (${draft.personality.length}/${MAX_TRAITS})`}>
                  <Chips
                    options={PERSONALITIES}
                    selected={draft.personality}
                    onToggle={toggleTrait}
                    disabled={v => draft.personality.length >= MAX_TRAITS && !draft.personality.includes(v)}
                  />
                </Field>
                <Field label="Dirección visual">
                  <Chips options={STYLES} selected={[draft.style]} onToggle={v => set('style', draft.style === v ? '' : v)} />
                  <TextInput value={draft.style} onChange={v => set('style', v)} placeholder="o describila: retro 70s, cálido, tipografía gruesa" maxLength={300} />
                </Field>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6">
                <Field label="Paleta">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {PALETTES.map(p => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => set('colors', draft.colors === p.value ? '' : p.value)}
                        aria-pressed={draft.colors === p.value}
                        className={cn(
                          'flex items-center gap-3 rounded-lg border bg-card p-2.5 text-left text-sm transition hover:border-foreground/30',
                          draft.colors === p.value && 'border-primary ring-2 ring-primary/20',
                        )}
                      >
                        <span className="flex -space-x-1.5">
                          {p.swatch.map(c => (
                            <span key={c} className="size-5 rounded-full border-2 border-card" style={{ background: c }} />
                          ))}
                        </span>
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <TextInput value={draft.colors} onChange={v => set('colors', v)} placeholder="o escribila: verde petróleo y dorado" maxLength={200} />
                </Field>
                <Field label="¿Qué evitar?" hint="Clichés del rubro, colores de la competencia, etc.">
                  <TextInput value={draft.avoid} onChange={v => set('avoid', v)} placeholder="Nada de rayos, cohetes ni gradientes genéricos" maxLength={300} />
                </Field>
              </div>
            )}
          </div>

          {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

          <div className="flex items-center justify-between gap-3">
            <Button type="button" variant="ghost" size="lg" onClick={() => setStep(s => s - 1)} disabled={step === 0 || pending}>
              <ArrowLeft /> Atrás
            </Button>
            <div className="flex items-center gap-3">
              {step >= 2 && !isLast && (
                <Button type="button" variant="ghost" size="lg" onClick={submit} disabled={pending}>
                  Saltar y crear
                </Button>
              )}
              <Button type="submit" size="lg" className="h-10 px-4" disabled={!canAdvance || pending}>
                {isLast ? (
                  <>
                    {pending ? 'Guardando…' : submitLabel} <Sparkles />
                  </>
                ) : (
                  <>
                    Siguiente <ArrowRight />
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>
      </section>

      <BriefPreview draft={draft} />
    </div>
  )
}

function BriefPreview({ draft }: { draft: BrandDraft }) {
  const rows: [string, string][] = [
    ['Rubro', draft.industry],
    ['Qué hace', draft.pitch],
    ['Público', draft.audience],
    ['Personalidad', draft.personality.join(' · ')],
    ['Estilo', draft.style],
    ['Colores', draft.colors],
    ['Evitar', draft.avoid],
  ]
  const filled = rows.filter(([, v]) => v.trim()).length + (draft.name.trim() ? 1 : 0)
  const total = rows.length + 1
  const palette = PALETTES.find(p => p.value === draft.colors)

  return (
    <aside className="hidden border-l bg-foreground text-background lg:flex lg:flex-col">
      <div className="sticky top-0 flex max-h-dvh flex-col gap-6 overflow-y-auto p-8">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-widest text-background/50">
          <span>Brief para la IA</span>
          <span>
            {filled}/{total}
          </span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-background/10">
          <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${(filled / total) * 100}%` }} />
        </div>

        <div className="space-y-3 py-6">
          <div className="flex h-3 gap-1">
            {(palette?.swatch ?? ['currentColor']).map(c => (
              <span key={c} className="w-10 rounded-sm opacity-90" style={{ background: c }} />
            ))}
          </div>
          <p className={cn('break-words text-5xl font-semibold tracking-tight', !draft.name && 'text-background/25')}>
            {draft.name || 'Tu marca'}
          </p>
          {draft.personality.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {draft.personality.map(t => (
                <span key={t} className="rounded-full border border-background/20 px-2.5 py-0.5 text-xs">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>

        <dl className="space-y-4 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[110px_1fr] gap-3">
              <dt className="font-mono text-[11px] uppercase tracking-wider text-background/40">{label}</dt>
              <dd className={cn('transition-colors', value.trim() ? 'text-background' : 'text-background/25')}>{value.trim() || '—'}</dd>
            </div>
          ))}
        </dl>

        <p className="mt-auto border-t border-background/10 pt-4 text-xs text-background/40">
          Este brief se suma a cada prompt de la grilla, así logos, íconos y piezas salen con el mismo contexto.
        </p>
      </div>
    </aside>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

function Chips({
  options,
  selected,
  onToggle,
  disabled,
}: {
  options: string[]
  selected: string[]
  onToggle: (v: string) => void
  disabled?: (v: string) => boolean
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(o => {
        const active = selected.includes(o)
        return (
          <button
            key={o}
            type="button"
            onClick={() => onToggle(o)}
            disabled={disabled?.(o)}
            aria-pressed={active}
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition',
              active ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:border-foreground/30',
              'disabled:cursor-not-allowed disabled:opacity-40',
            )}
          >
            {active && <Check className="size-3.5" />}
            {o}
          </button>
        )
      })}
    </div>
  )
}

function TextInput({ value, onChange, placeholder, maxLength }: { value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number }) {
  return (
    <div className="relative">
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        className="h-10 w-full rounded-lg border bg-card pr-11 pl-3 text-sm outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/15"
      />
      <DictationButton value={value} onChange={v => onChange(v.slice(0, maxLength))} className="absolute top-1 right-1" />
    </div>
  )
}

function TextArea({
  value,
  onChange,
  placeholder,
  maxLength,
  autoFocus,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  maxLength?: number
  autoFocus?: boolean
}) {
  return (
    <div className="relative">
      <textarea
        autoFocus={autoFocus}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        rows={4}
        className="w-full resize-none rounded-lg border bg-card p-3 pb-10 text-base outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/15"
      />
      <div className="absolute right-2 bottom-2 flex items-center gap-2">
        {maxLength && <span className="pointer-events-none font-mono text-[10px] text-muted-foreground">{value.length}/{maxLength}</span>}
        <DictationButton value={value} onChange={v => onChange(v.slice(0, maxLength))} />
      </div>
    </div>
  )
}
