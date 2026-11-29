import { NextRequest, NextResponse } from 'next/server';

const ADMIN_HOST = process.env.NEXT_PUBLIC_ADMIN_HOST?.trim().toLowerCase() || '';

function isAdminHost(hostHeader: string): boolean {
  const hostname = hostHeader.split(':')[0].toLowerCase();
  if (ADMIN_HOST && hostname === ADMIN_HOST) {
    return true;
  }
  // Allow local subdomain testing via admin.localtest.me:3000
  return hostname.startsWith('admin.') && hostname !== 'localhost';
}

export function middleware(request: NextRequest) {
  const host = request.headers.get('host') ?? '';
  const { pathname } = request.nextUrl;

  if (isAdminHost(host)) {
    if (!pathname.startsWith('/admin')) {
      const url = request.nextUrl.clone();
      url.pathname = pathname === '/' ? '/admin' : `/admin${pathname}`;
      return NextResponse.rewrite(url);
    }
    return NextResponse.next();
  }

  // On production main domain, redirect direct `/admin/*` access to `https://admin.<domain>/*`
  if (ADMIN_HOST && pathname.startsWith('/admin')) {
    const targetPath = pathname.replace(/^\/admin/, '') || '/';
    const targetUrl = new URL(targetPath + request.nextUrl.search, `https://${ADMIN_HOST}`);
    return NextResponse.redirect(targetUrl, 308);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)'],
};
