'use client';

import { useEffect, useState } from 'react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { loadActiveAssembly } from '@/lib/assembly';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { startPolling } from '@/lib/polling';
import type { Perhimpunan } from '@/types/database';

export function useActiveAssembly() {
  const [state, setState] = useState<{ event: Perhimpunan | null; count: number; loading: boolean; error: string | null }>({
    event: null, count: 0, loading: true, error: null,
  });
  useEffect(() => startPolling(
    () => getSupabaseConfig() ? loadActiveAssembly(getBrowserSupabase()) : Promise.resolve({ event: null, count: 0 }),
    snapshot => setState({ ...snapshot, loading: false, error: null }),
    () => setState({ event: null, count: 0, loading: false, error: 'Maklumat sesi tidak dapat dimuatkan. Cuba lagi sebentar.' }),
  ), []);
  return state;
}
