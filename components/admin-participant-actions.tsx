'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Copy, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import type { KehadiranPeserta } from '@/types/database';

export function AdminParticipantActions({ participant, onPreview }: { participant: KehadiranPeserta; onPreview: (participant: KehadiranPeserta) => void }) {
  const [copying, setCopying] = useState(false);
  const [feedback, setFeedback] = useState<{ copied: boolean; url: string } | null>(null);
  const cardPath = `/kad/${encodeURIComponent(participant.token_pasport)}`;
  const actionClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold hover:border-[#987b3c] hover:bg-[#f6f3eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#101e35] disabled:opacity-50';

  async function copyLink() {
    setCopying(true); setFeedback(null);
    const url = new URL(cardPath, window.location.origin).href;
    try { await navigator.clipboard.writeText(url); setFeedback({ copied: true, url }); }
    catch { setFeedback({ copied: false, url }); }
    finally { setCopying(false); }
  }

  return <div className="min-w-64 text-left">
    <div className="flex flex-wrap gap-2">
      <Link href={cardPath} className={actionClass} aria-label={`Buka kad untuk ${participant.nama_pegawai}`}><ExternalLink className="size-3.5" />Buka kad</Link>
      <button type="button" disabled={copying} onClick={copyLink} className={actionClass} aria-label={`Salin pautan kad untuk ${participant.nama_pegawai}`}>
        {copying ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" /> : feedback?.copied ? <Check className="size-3.5 text-emerald-700" /> : <Copy className="size-3.5" />}Salin pautan
      </button>
      <button type="button" onClick={() => onPreview(participant)} className={actionClass} aria-label={`Jana semula kad untuk ${participant.nama_pegawai}`}><RefreshCw className="size-3.5" />Jana semula kad</button>
    </div>
    {feedback && <div className="mt-2 max-w-sm text-xs leading-relaxed">
      <p role="status" className={feedback.copied ? 'text-emerald-700' : 'text-slate-600'}>{feedback.copied ? 'Pautan kad disalin.' : 'Salin pautan kad di bawah secara manual.'}</p>
      {!feedback.copied && <input aria-label={`Pautan kad untuk ${participant.nama_pegawai}`} readOnly value={feedback.url} onFocus={e => e.currentTarget.select()} className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm" />}
    </div>}
  </div>;
}
