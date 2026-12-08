// Generates a scoped capability only in ignored files. Prints its digest, never
// the credential. Apply the digest with an owner connection, not a browser key.
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const paths=['.env.local','.env.production'];
let secret;
for(const path of paths){
  const text=existsSync(path)?readFileSync(path,'utf8'):'';
  const present=text.match(/^APP_SECURITY_SECRET=(.+)$/m)?.[1]?.trim();
  if(present){if(secret&&secret!==present)throw new Error('Existing capability values disagree. Resolve locally before provisioning.');secret=present;}
}
secret??=randomBytes(32).toString('hex');
if(secret.length<32 || !/^[a-zA-Z0-9_-]+$/.test(secret))throw new Error('Use a random capability of at least 32 characters.');
for(const path of paths){
  const text=existsSync(path)?readFileSync(path,'utf8'):'';
  if(!/^APP_SECURITY_SECRET=.+$/m.test(text)){
    const withoutEmpty=text.replace(/^APP_SECURITY_SECRET=\s*$/m,'');
    writeFileSync(path,withoutEmpty.trimEnd()+`\nAPP_SECURITY_SECRET=${secret}\n`);
  }
}
console.log(JSON.stringify({keyHash:createHash('sha256').update(secret).digest('hex'),files:paths}));
