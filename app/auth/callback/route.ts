import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/brands'
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/brands'

  const oauthError = searchParams.get('error_description') ?? searchParams.get('error')
  if (oauthError) return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(oauthError)}`)

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${origin}${safeNext}`)
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.message)}`)
  }
  return NextResponse.redirect(`${origin}/login?error=missing_code`)
}
