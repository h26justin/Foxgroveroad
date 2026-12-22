import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// Routes that don't require authentication. Matched as an exact path or a
// path prefix followed by '/', so '/arrival' does not also open '/arrivals'.
const PUBLIC_PATHS = [
  '/login',
  '/signup',
  '/auth',
  '/arrival', // tokenised guest arrival packet
  '/invite', // tokenised gathering invite + RSVP
  '/api/home-assistant', // handler checks Authorization: Bearer HOME_ASSISTANT_TOKEN
  '/api/calendar', // tokenised iCal feed fetched by calendar apps
  '/api/cron', // Vercel Cron; each handler checks Authorization: Bearer CRON_SECRET
  '/offline',
  '/sw.js',
  '/manifest.json',
]

function isPublicPath(path: string) {
  return PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + '/'))
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // IMPORTANT: don't run code between createServerClient and getClaims().
  // getClaims() verifies the JWT locally (asymmetric signing keys, JWKS
  // cached) and refreshes the session if needed, avoiding a round trip to
  // the Auth server on every request. Server components / actions still use
  // getUser() via lib/auth.ts for authoritative checks.
  const { data } = await supabase.auth.getClaims()
  const user = data?.claims?.sub ? data.claims : null

  const path = request.nextUrl.pathname
  const isPublic = isPublicPath(path)

  // Logged-out user trying to access a protected page → /login
  if (!user && !isPublic) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('next', path)
    return NextResponse.redirect(url)
  }

  // Logged-in user on /login or /signup → / (root page routes by role)
  if (user && (path === '/login' || path === '/signup')) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
