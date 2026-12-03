import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import * as audit from '../../lib/audit-trail.ts';

test('audit pagination retains filters and uses a stable timestamp/id cursor', async () => {
  const rows = Array.from({ length: 51 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(100 - i).padStart(12, '0')}`,
    occurred_at: '2026-10-31T01:02:03.123456+00:00',
  }));
  let requests = 0;
  const client = createClient('https://test.supabase.co', 'public-test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async input => {
      const url = new URL(String(input));
      assert.equal(url.pathname, '/rest/v1/audit_trail');
      assert.equal(url.searchParams.get('order'), 'occurred_at.desc,id.desc');
      assert.equal(url.searchParams.get('limit'), '51');
      assert.equal(url.searchParams.get('table_name'), 'eq.atur_cara');
      assert.equal(url.searchParams.get('operation'), 'eq.UPDATE');
      if (requests++) {
        assert.equal(url.searchParams.get('or'), '(occurred_at.lt.2026-10-31T01:02:03.123456+00:00,and(occurred_at.eq.2026-10-31T01:02:03.123456+00:00,id.lt.00000000-0000-4000-8000-000000000051))');
        return Response.json([]);
      }
      return Response.json(rows);
    } },
  });
  const filters = { table: 'atur_cara', operation: 'UPDATE' };
  const first = await audit.loadAuditTrail(client, filters);
  assert.equal(first.rows.length, 50);
  assert.equal(first.rows.at(-1).id, '00000000-0000-4000-8000-000000000051');
  assert.ok(first.nextCursor);
  const second = await audit.loadAuditTrail(client, { ...filters, cursor: first.nextCursor });
  assert.deepEqual(second.rows, []);
  assert.equal(second.nextCursor, null);
});

test('invalid audit filters cannot inject PostgREST expressions', async () => {
  const client = createClient('https://test.supabase.co', 'public-test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async input => {
      const url = new URL(String(input));
      assert.equal(url.searchParams.has('or'), false);
      assert.equal(url.searchParams.has('table_name'), false);
      assert.equal(url.searchParams.has('operation'), false);
      return Response.json([]);
    } },
  });
  await audit.loadAuditTrail(client, { table: 'unknown', operation: 'DROP', cursor: 'injected),id.gt.0' });
});

test('audit load errors do not masquerade as empty history', async () => {
  const client = createClient('https://test.supabase.co', 'public-test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async () => Response.json({ message: 'audit unavailable' }, { status: 403 }) },
  });
  await assert.rejects(audit.loadAuditTrail(client), /audit unavailable/);
});
