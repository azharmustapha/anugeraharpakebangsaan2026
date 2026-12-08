import test from 'node:test';
import assert from 'node:assert/strict';
import { authCookieOptions } from '../../lib/auth/cookies.ts';

test('SDK cookie defaults cannot extend the application session-cookie lifetime', () => {
  assert.equal(authCookieOptions({maxAge:400*24*60*60}).maxAge,604800);
  assert.equal(authCookieOptions({maxAge:60}).maxAge,60);
});
test('cookie deletion and security attributes survive SDK options', () => {
  const value=authCookieOptions({maxAge:0,httpOnly:false,sameSite:'none',path:'/wrong'});
  assert.equal(value.maxAge,0);assert.equal(value.httpOnly,true);assert.equal(value.sameSite,'lax');assert.equal(value.path,'/');
});
