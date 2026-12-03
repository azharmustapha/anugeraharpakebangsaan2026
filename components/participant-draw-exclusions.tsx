'use client';

import { useRef, useState } from 'react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import type { ParticipantRow } from '@/lib/admin-overview';
import type { DrawExclusions } from '@/types/database';

export function ParticipantDrawExclusions({ eventId, participant, disabled, onSaved }: {
  eventId: string;
  participant: ParticipantRow;
  disabled: boolean;
  onSaved: (field: keyof DrawExclusions, value: boolean) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const flags = participant.registration ?? participant.attendance;

  async function save(kind: 'slot' | 'utama', excluded: boolean) {
    if (disabled || busy.current) return;
    busy.current = true;
    setSaving(true); setError('');
    try {
      const { error } = await getBrowserSupabase().rpc('set_participant_draw_exclusion', {
        event_id: eventId,
        registration_id: participant.registration?.id ?? null,
        attendance_id: participant.registration ? null : participant.attendance?.id ?? null,
        draw_kind: kind, excluded,
      });
      if (error) throw new Error(error.code === 'PGRST202'
        ? 'Tetapan belum tersedia. Jalankan migrasi pengecualian cabutan.'
        : 'Tetapan tidak dapat disimpan. Semak sambungan dan cuba lagi.');
      onSaved(kind === 'slot' ? 'kecuali_cabutan_slot' : 'kecuali_cabutan_utama', excluded);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Tetapan tidak dapat disimpan.');
    } finally { busy.current = false; setSaving(false); }
  }

  return <div className="min-w-40" aria-busy={saving}>
    <fieldset disabled={disabled || saving} aria-label={`Pengecualian cabutan ${participant.nama_pegawai}`}>
      {(['slot', 'utama'] as const).map(kind => <label key={kind} className="flex min-h-11 cursor-pointer items-center gap-2 text-xs has-disabled:cursor-wait has-disabled:opacity-50">
        <input type="checkbox" className="size-4 accent-[#101e35]" checked={Boolean(kind === 'slot' ? flags?.kecuali_cabutan_slot : flags?.kecuali_cabutan_utama)} onChange={e => void save(kind, e.target.checked)} />
        Cabutan {kind}
      </label>)}
    </fieldset>
    {saving && <p role="status" className="mt-1 text-xs text-slate-500">Menyimpan…</p>}
    {error && <p role="alert" className="mt-1 max-w-52 text-xs text-red-700">{error}</p>}
  </div>;
}
