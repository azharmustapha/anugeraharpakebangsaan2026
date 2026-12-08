// Existing auth/data tests isolate their own boundary; separate rate-limit tests
// exercise the real limiter and database state machine.
import { loadTs } from './load-ts.mjs';
process.env.APP_SECURITY_SECRET??='test-only-capability-for-unit-tests-not-issued';
const {RateLimitError,rateLimitResponse}=loadTs('lib/security/rate-limit.ts');
export const allowSecurity={
  limitRequest:async()=>null,
  beginLogin:async()=>({subject:'test-subject',attempt:'test-attempt'}),
  finishLogin:async()=>({allowed:true,locked:false}),
  RateLimitError,rateLimitResponse,
};
