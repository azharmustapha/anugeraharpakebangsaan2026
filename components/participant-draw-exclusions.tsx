'use client';

import { useRef, useState } from 'react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import type { ParticipantRow } from '@/lib/admin-overview';
import { isExcludedFromLuckyDraw } from '@/lib/cabutan';

export function ParticipantDrawExclusions({ eventId, participant, disabled, onSaved }: {
  eventId: string;
  participant: ParticipantRow;
  disabled: boolean;
  onSaved: (value: boolean) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const flags = participant.registration ?? participant.attendance;

  async function save(excluded: boolean) {
    if (disabled || busy.current) return;
    busy.current = true;
    setSaving(true); setError('');
    try {
      const { error } = await getBrowserSupabase().rpc('set_lucky_draw_exclusion', {
        event_id: eventId,
        registration_id: participant.registration?.id ?? null,
        attendance_id: participant.registration ? null : participant.attendance?.id ?? null,
        excluded,
      });
      if (error) throw new Error(error.code === 'PGRST202'
        ? 'Tetapan belum tersedia. Jalankan migrasi pengecualian cabutan.'
        : 'Tetapan tidak dapat disimpan. Semak sambungan dan cuba lagi.');
      onSaved(excluded);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Tetapan tidak dapat disimpan.');
    } finally { busy.current = false; setSaving(false); }
  }

  return <div className="min-w-40" aria-busy={saving}>
    <fieldset disabled={disabled || saving} aria-label={`Pengecualian cabutan bertuah ${participant.nama_pegawai}`}>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm has-disabled:cursor-wait has-disabled:opacity-50">
        <input type="checkbox" className="size-4 accent-[#101e35]" checked={isExcludedFromLuckyDraw(flags)} onChange={e => void save(e.target.checked)} />
        Cabutan bertuah
      </label>
    </fieldset>
    {saving && <p role="status" className="mt-1 text-xs text-slate-500">Menyimpan…</p>}
    {error && <p role="alert" className="mt-1 max-w-52 text-xs text-red-700">{error}</p>}
  </div>;
}
