'use client'

// Voice dictation for any text field, via the browser's Web Speech API (Chrome, Edge, Safari).
// Usage: <DictationButton value={text} onChange={setText} /> next to a textarea/input.
// The button hides itself when the browser has no speech recognition.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Mic, Square } from 'lucide-react'
import { cn } from '@/lib/utils'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Recognition = any

function getRecognitionCtor(): (new () => Recognition) | null {
  if (typeof window === 'undefined') return null
  const w = window as any
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const subscribe = () => () => {}
export function useDictationSupported() {
  return useSyncExternalStore(subscribe, () => getRecognitionCtor() !== null, () => false)
}

type Options = { lang?: string; onFinal: (text: string) => void }

export function useDictation({ lang = 'es-AR', onFinal }: Options) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const recRef = useRef<Recognition | null>(null)
  const onFinalRef = useRef(onFinal)
  onFinalRef.current = onFinal

  const stop = useCallback(() => {
    recRef.current?.stop()
  }, [])

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor()
    if (!Ctor || recRef.current) return
    const rec: Recognition = new Ctor()
    rec.lang = lang
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (event: any) => {
      let live = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) onFinalRef.current(result[0].transcript.trim())
        else live += result[0].transcript
      }
      setInterim(live)
    }
    rec.onend = () => {
      recRef.current = null
      setListening(false)
      setInterim('')
    }
    rec.onerror = () => rec.stop()
    recRef.current = rec
    rec.start()
    setListening(true)
  }, [lang])

  useEffect(() => () => recRef.current?.abort(), [])

  return { listening, interim, start, stop, toggle: () => (recRef.current ? stop() : start()) }
}

type ButtonProps = {
  value: string
  onChange: (value: string) => void
  lang?: string
  className?: string
  /** Shows the not-yet-final words in a small bubble above the button */
  showInterim?: boolean
}

export function DictationButton({ value, onChange, lang, className, showInterim = true }: ButtonProps) {
  const supported = useDictationSupported()
  const valueRef = useRef(value)
  valueRef.current = value
  const { listening, interim, toggle } = useDictation({
    lang,
    onFinal: text => {
      if (!text) return
      const current = valueRef.current
      const sep = current && !/\s$/.test(current) ? ' ' : ''
      onChange(current + sep + text)
    },
  })

  if (!supported) return null

  return (
    <span className={cn('relative inline-flex', className)}>
      {showInterim && listening && interim && (
        <span className="pointer-events-none absolute right-0 bottom-full mb-2 max-w-64 truncate rounded-md bg-foreground px-2 py-1 text-xs text-background shadow">
          {interim}
        </span>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-pressed={listening}
        aria-label={listening ? 'Detener dictado' : 'Dictar por voz'}
        title={listening ? 'Detener dictado' : 'Dictar por voz'}
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-full border transition',
          listening
            ? 'animate-pulse border-destructive bg-destructive text-white'
            : 'bg-background text-muted-foreground hover:border-primary hover:text-primary',
        )}
      >
        {listening ? <Square className="size-3.5 fill-current" /> : <Mic className="size-4" />}
      </button>
    </span>
  )
}
