import 'server-only';
import { createHash, createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { requireSupabaseConfig } from '../supabase/config';
import { securityKey } from './headers';

export type RatePolicy='api'|'login_ip'|'check_in_ip'|'check_in_identity'|'passport_ip'|'draw_connect'|'draw_send'|'logout_ip';
export class RateLimitError extends Error {
  constructor(public status=503, public reason='unavailable',public retryAfter=1,public limit?:number){super(reason);}
}
export function clientAddress(request: NextRequest) {
  const header=process.env.VERCEL==='1'?'x-vercel-forwarded-for':process.env.TRUSTED_CLIENT_IP_HEADER;
  const address=header?request.headers.get(header)?.split(',')[0].trim():undefined;
  if (!address || !isIP(address)) return process.env.NODE_ENV==='production'?'unavailable':'local';
  if (isIP(address)===4) return address;
  if (/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(address)) return address.slice(7);
  // Group IPv6 privacy addresses by /64, rather than letting interface IDs evade budgets.
  const normalized=new URL(`http://[${address}]/`).hostname.slice(1,-1);
  const [left,right='']=normalized.split('::');
  const first=left?left.split(':'):[];const last=right?right.split(':'):[];
  return [...first,...Array(Math.max(0,8-first.length-last.length)).fill('0'),...last]
    .slice(0,4).map(part=>parseInt(part,16).toString(16)).join(':')+'::/64';
}
export function emailSubject(email:string){return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');}
function subject(policy:string,value:string){return createHmac('sha256',securityKey()).update(`${policy}:${value}`).digest('hex');}

async function gate(action:string,key:string,policy:string|null=null,attempt:string|null=null,outcome:string|null=null){
  try{
    const {url,key:publicKey}=requireSupabaseConfig();
    const client=createClient(url,publicKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
      global:{headers:{'x-app-security-key':securityKey()},fetch:(input,init)=>fetch(input,{...init,
        cache:'no-store',signal:AbortSignal.timeout(4000)})}});
    const {data,error}=await client.rpc('security_gate',{action,subject:key,policy_name:policy,attempt,outcome});
    if(error || !data || typeof data.allowed!=='boolean')throw new Error('Counter unavailable');
    return data as {allowed:boolean;reason?:string;retryAfter?:number;limit?:number;attempt?:string;locked?:boolean};
  }catch{throw new RateLimitError();}
}
export function rateLimitResponse(error:unknown){
  const limit=error instanceof RateLimitError?error:new RateLimitError();
  const headers:Record<string,string>={'Cache-Control':'private, no-store','Retry-After':String(Math.max(1,limit.retryAfter))};
  if(limit.limit)headers['RateLimit-Limit']=String(limit.limit);
  if(limit.status===429)headers['RateLimit-Remaining']='0';
  return NextResponse.json({ok:false,reason:limit.reason,error:limit.reason,
    message:limit.status===429?'Too many requests. Try again later.':'Service temporarily unavailable.'},{status:limit.status,headers});
}
// failOpen: when the shared counter itself is unavailable (database slow or down), let the
// request through instead of answering 503. Used only for guest check-in, whose RPC is
// idempotent and still validates the session and preregistration, so a counter outage at
// the door does not turn away every guest at once. A real over-limit answer stays 429.
export async function limitRequest(request:NextRequest,policy:RatePolicy,value?:string,options:{failOpen?:boolean}={}){
  try{
    const result=await gate('consume',subject(policy,value??clientAddress(request)),policy);
    return result.allowed?null:rateLimitResponse(new RateLimitError(429,'rate_limited',result.retryAfter,result.limit));
  }catch(error){return options.failOpen?null:rateLimitResponse(error);}
}
export interface LoginLease{subject:string;attempt:string}
export async function beginLogin(email:string):Promise<LoginLease>{
  const key=emailSubject(email);const result=await gate('login_begin',key);
  if(!result.allowed)throw new RateLimitError(429,result.reason==='locked'?'account_locked':'rate_limited',result.retryAfter);
  if(!result.attempt)throw new RateLimitError();
  return{subject:key,attempt:result.attempt};
}
export async function finishLogin(lease:LoginLease,outcome:'success'|'failure'|'ignored'){
  const result=await gate('login_finish',lease.subject,null,lease.attempt,outcome);
  if(!result.allowed)throw new RateLimitError(429,'rate_limited',1);
  return result;
}
