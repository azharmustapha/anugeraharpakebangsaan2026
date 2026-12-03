'use client';

import { useId } from 'react';

export function SeatingFields({ tables, seats, onTablesChange, onSeatsChange, disabled = false }: {
  tables: string; seats: string; onTablesChange: (value: string) => void; onSeatsChange: (value: string) => void; disabled?: boolean;
}) {
  const id = useId();
  const capacity = Number(tables) * Number(seats);
  return <fieldset disabled={disabled} className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-2">
    <legend className="px-2 text-sm font-semibold">Tetapan meja peserta</legend>
    <div><label htmlFor={`${id}-tables`} className="mb-2 block text-xs">Jumlah meja tersedia</label><input id={`${id}-tables`} type="number" min={1} max={10000} step={1} required className="registration-input" value={tables} onChange={e => onTablesChange(e.target.value)} /></div>
    <div><label htmlFor={`${id}-seats`} className="mb-2 block text-xs">Bilangan peserta setiap meja</label><input id={`${id}-seats`} type="number" min={1} max={1000} step={1} required className="registration-input" value={seats} onChange={e => onSeatsChange(e.target.value)} /></div>
    <p className="text-xs leading-relaxed text-slate-600 sm:col-span-2">Kapasiti: <strong>{Number.isSafeInteger(capacity) && capacity > 0 ? capacity.toLocaleString('ms-MY') : '—'} peserta</strong>. Meja dipilih secara rawak selepas kehadiran disahkan. Meja peserta sedia ada dikekalkan.</p>
  </fieldset>;
}
