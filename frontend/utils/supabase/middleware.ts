import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

function homePathForRole(role: string | null | undefined): string {
    if (role === 'faculty') return '/dashboard/faculty'
    if (role === 'student') return '/dashboard/student'
    return '/dashboard'
}

export async function updateSession(request: NextRequest) {
    let supabaseResponse = NextResponse.next({
        request,
    })

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll()
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
                    supabaseResponse = NextResponse.next({
                        request,
                    })
                    cookiesToSet.forEach(({ name, value, options }) =>
                        supabaseResponse.cookies.set(name, value, options)
                    )
                },
            },
        }
    )

    const { data: { user }, error } = await supabase.auth.getUser()
    const path = request.nextUrl.pathname

    // 1. Unauthenticated (or auth check error) trying to access dashboard -> login
    if ((error || !user) && path.startsWith('/dashboard')) {
        const url = request.nextUrl.clone()
        url.pathname = '/login'
        return NextResponse.redirect(url)
    }

    // 2. Authenticated user on auth pages -> role-appropriate home
    if (user && (path === '/login' || path === '/register')) {
        const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .maybeSingle()

        const url = request.nextUrl.clone()
        url.pathname = homePathForRole(profile?.role)
        return NextResponse.redirect(url)
    }

    return supabaseResponse
}
