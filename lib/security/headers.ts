import 'server-only';

export function securityKey() {
  const key=process.env.APP_SECURITY_SECRET;
  if (!key || key.length<32) throw new Error('APP_SECURITY_SECRET must be configured on the server.');
  return key;
}

export function databaseFetch(input: RequestInfo | URL, init?: RequestInit) {
  const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
  if (url.pathname.startsWith('/rest/v1/')) {
    const headers=new Headers(init?.headers);
    headers.set('x-app-security-key',securityKey());
    return fetch(input,{...init,headers});
  }
  return fetch(input,init);
}
