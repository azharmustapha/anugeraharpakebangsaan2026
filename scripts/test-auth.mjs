import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const appUrl = process.env.TEST_APP_URL;
if (appUrl) {
  for (const path of ['/admin','/admin/peserta','/admin/sesi-baru','/admin/tentatif','/admin/imbas','/admin/cabutan','/admin/cabutan/paparan','/admin/audit']) {
    for (const forged of [false,true]) {
      const response = await fetch(new URL(path,appUrl), {
        redirect:'manual', headers: forged ? {Cookie:'admin_brsa_auth=sah'} : {},
      });
      assert.ok([302,303,307,308].includes(response.status),`Protected route failed: ${path}`);
      assert.equal(new URL(response.headers.get('location'),appUrl).pathname,'/admin/login');
    }
  }
  console.log('PASS: direct admin routes reject anonymous requests and forged legacy cookies.');
} else console.log('SKIPPED: app route checks need TEST_APP_URL.');

const required = ['TEST_SUPABASE_URL','TEST_SUPABASE_ANON_KEY','TEST_ADMIN_EMAIL','TEST_ADMIN_PASSWORD','TEST_MEMBER_EMAIL','TEST_MEMBER_PASSWORD'];
if (required.some(name => !process.env[name])) {
  console.log('SKIPPED: live Supabase login checks need test-only URL/key and disposable admin/member accounts.');
} else {
const makeClient = () => createClient(process.env.TEST_SUPABASE_URL,process.env.TEST_SUPABASE_ANON_KEY, {
  auth: {persistSession:false,autoRefreshToken:false},
});
const adminClient = makeClient();
const memberClient = makeClient();
try {
  const wrong = await makeClient().auth.signInWithPassword({email:process.env.TEST_ADMIN_EMAIL,password:'deliberately-wrong-test-password'});
  assert.ok(wrong.error,'Invalid password was accepted');
  const memberLogin = await memberClient.auth.signInWithPassword({email:process.env.TEST_MEMBER_EMAIL,password:process.env.TEST_MEMBER_PASSWORD});
  assert.equal(Boolean(memberLogin.error),false,'Test member login failed');
  const memberAccess = await memberClient.rpc('is_admin');
  assert.equal(memberAccess.error,null);
  assert.equal(memberAccess.data,false);
  const enrollment = await memberClient.from('admin_users').insert({user_id:memberLogin.data.user.id});
  assert.ok(enrollment.error,'Self-enrollment was permitted');
  const adminLogin = await adminClient.auth.signInWithPassword({email:process.env.TEST_ADMIN_EMAIL,password:process.env.TEST_ADMIN_PASSWORD});
  assert.equal(Boolean(adminLogin.error),false,'Test administrator login failed');
  const adminAccess = await adminClient.rpc('is_admin');
  assert.equal(adminAccess.error,null);
  assert.equal(adminAccess.data,true);
  const {error:signOutError} = await adminClient.auth.signOut();
  assert.equal(signOutError,null);
  assert.equal((await adminClient.auth.getSession()).data.session,null);
  console.log('PASS: incorrect password, non-admin access, self-enrollment, admin membership and sign-out.');
} finally {
  await adminClient.auth.signOut();
  await memberClient.auth.signOut();
}
}
