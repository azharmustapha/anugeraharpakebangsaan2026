import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';
import { limitRequest } from '@/lib/security/rate-limit';
import { NextResponse } from 'next/server';

export async function proxy(request: NextRequest) {
  if(request.nextUrl.pathname==='/api' || request.nextUrl.pathname.startsWith('/api/')){
    // Logout must always be able to clear local cookies, even during an outage/limit.
    if(request.method!=='OPTIONS' && request.nextUrl.pathname!=='/api/admin/logout'){
      const limited=await limitRequest(request,'api');if(limited)return limited;
    }
    return NextResponse.next();
  }
  return updateSession(request);
}

export const config = { matcher: ['/admin/:path*','/api/:path*'] };
