'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Gift, History, Loader2, Maximize, Minimize, Monitor, Play, RotateCcw, Settings2, Trophy, Users, X } from 'lucide-react';
import { useSimpleDraw } from '@/hooks/use-simple-draw';
import { formatDrawNumber } from '@/lib/cabutan-program';
import { getSimpleDrawIndex, parseDrawTotal } from '@/lib/simple-draw';
import RollingNumberMachine from './rolling-number-machine';
import './simple-draw-screen.css';

type DrawState = ReturnType<typeof useSimpleDraw>;

export default function SimpleDrawScreen({ projector = false }: { projector?: boolean }) {
  const draw = useSimpleDraw(projector);
  return <SimpleDrawView draw={draw} projector={projector} />;
}

export function SimpleDrawView({ draw, projector = false }: { draw: DrawState; projector?: boolean }) {
  const screen = useRef<HTMLElement>(null);
  const [fullscreen,setFullscreen] = useState(false);
  const [theater,setTheater] = useState(false);
  const [showHistory,setShowHistory] = useState(false);
  const [totalInput,setTotalInput] = useState('');
  const [inputError,setInputError] = useState('');
  const [editing,setEditing] = useState(false);
  const closeHistory = useCallback(()=>setShowHistory(false),[]);
  const { session,progress,playback,winner } = draw;
  const onStage = playback?.winner ?? winner;
  const active = !!playback || draw.working || draw.preparing;
  const confirmed = draw.winners.filter(row => row.status_pemenang !== 'tidak_hadir');
  const recent = confirmed.filter(row => row.id !== playback?.drawId).slice(0,4);
  const finished = progress.finished && !playback;
  const configured = progress.total !== null;
  const shownOrdinal = onStage ? getSimpleDrawIndex(confirmed,onStage.id)+1 : 0;
  const stageLabel = draw.loading ? 'Memuatkan cabutan' : playback ? 'Siapakah yang bertuah?' : draw.preparing ? 'Cabutan bermula…'
    : onStage ? 'Tahniah, anda bertuah!' : finished ? 'Cabutan selesai' : 'Rezeki siapa malam ini?';

  useEffect(() => {
    const change = () => setFullscreen(document.fullscreenElement === screen.current);
    document.addEventListener('fullscreenchange',change);
    return () => document.removeEventListener('fullscreenchange',change);
  },[]);

  useEffect(() => {
    if (!theater) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setTheater(false); };
    document.addEventListener('keydown',escape);
    return () => document.removeEventListener('keydown',escape);
  },[theater]);

  async function toggleFullscreen() {
    try {
      if (theater) setTheater(false);
      else if (document.fullscreenElement === screen.current) await document.exitFullscreen();
      else if (screen.current?.requestFullscreen) await screen.current.requestFullscreen();
      else setTheater(true);
    } catch { setTheater(true); }
  }

  function editTotal() {
    setTotalInput(session?.jumlah_cabutan?.toString() ?? '');
    setInputError('');
    setEditing(true);
  }

  async function saveTotal(event: React.FormEvent) {
    event.preventDefault();
    const value = parseDrawTotal(totalInput);
    if (value === null) { setInputError('Masukkan nombor bulat antara 1 hingga 10000.'); return; }
    if (value < progress.completed) { setInputError(`Jumlah minimum ialah ${progress.completed}, mengikut pemenang sedia ada.`); return; }
    setInputError('');
    if (await draw.saveTotal(value)) setEditing(false);
  }

  return <main ref={screen} className={`lucky-screen${projector ? ' is-projector' : ''}${fullscreen || theater ? ' is-fullscreen' : ''}${theater ? ' is-theater' : ''}${playback ? ' is-drawing' : ''}`}>
    <header className="lucky-toolbar">
      <Link href={projector ? '/admin/cabutan' : '/admin'} className="lucky-back"><ArrowLeft aria-hidden="true" /><span>{projector ? 'Kawalan admin' : 'Pentadbir'}</span></Link>
      <span className="lucky-toolbar-title">Cabutan bertuah</span>
      <div className="lucky-tools">
        {!projector && <Link href="/admin/cabutan/paparan" target="_blank" rel="noopener noreferrer" aria-label="Paparan dewan"><Monitor aria-hidden="true" /><span>Paparan dewan</span></Link>}
        <button type="button" onClick={()=>setShowHistory(value=>!value)} aria-label="Semua pemenang" aria-expanded={showHistory} aria-controls="lucky-history"><History aria-hidden="true" /><span>Semua pemenang</span></button>
        <button type="button" onClick={()=>void toggleFullscreen()} aria-pressed={fullscreen || theater} aria-label={fullscreen || theater ? 'Keluar skrin penuh' : 'Skrin penuh'}>{fullscreen || theater ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}<span>{fullscreen || theater ? 'Keluar' : 'Skrin penuh'}</span></button>
      </div>
    </header>

    <div className="lucky-heading"><div className="lucky-event"><span className="lucky-event-mark" aria-hidden="true">ARPA<span>2026</span></span><div><p>Majlis Pengiktirafan ARPA 2026</p><h1>Cabutan bertuah</h1></div></div><p className="lucky-session">{session?.tajuk ?? 'Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026'}</p></div>

    {draw.error && <div className="lucky-alert" role="alert">{draw.error}{!session && !draw.loading && <button type="button" onClick={()=>window.location.reload()}>Cuba semula</button>}</div>}
    {draw.notice && !projector && <p className="lucky-notice" role="status"><Check aria-hidden="true" />{draw.notice}</p>}

    <div className="lucky-layout">
      <section className="lucky-stage" aria-labelledby="lucky-stage-title">
        <div className="lucky-stage-top"><span><Gift aria-hidden="true" />{playback ? `Cabutan ${playback.index+1}` : onStage ? `Pemenang cabutan ${shownOrdinal || progress.completed}` : finished ? 'Semua cabutan selesai' : configured ? `Cabutan ${Math.min(progress.completed+1,progress.total!)}` : 'Menanti cabutan'}</span><span>{configured ? `${progress.completed} daripada ${progress.total} pemenang` : 'Sedia untuk bermula'}</span></div>
        <div className="lucky-stage-center">
          <span className="lucky-trophy" aria-hidden="true"><Trophy /></span>
          <h2 id="lucky-stage-title">{stageLabel}</h2>
          <RollingNumberMachine drawId={playback?.drawId ?? null} candidates={playback?.candidates ?? []}
            winner={onStage} startedAt={playback?.startedAt} onComplete={draw.finishPlayback}
            loading={draw.loading} preparing={draw.preparing}
            idleMessage={projector ? 'Nantikan nombor bertuah anda' : 'Mulakan cabutan untuk melihat pemenang'} />
          {onStage && !playback && <p className="lucky-winner-caption"><Trophy aria-hidden="true" />{onStage.status_pemenang === 'menunggu' ? 'Menunggu pengesahan admin' : 'Pemenang cabutan bertuah'}</p>}
        </div>
        <div className="lucky-stage-bottom"><span>{playback ? 'Nombor sedang bergilir…' : finished ? 'Terima kasih atas penyertaan anda' : 'Semoga berjaya kepada semua hadirin'}</span><span>Majlis Pengiktirafan ARPA 2026</span></div>
      </section>

      {!projector && <aside className="lucky-console" aria-label="Kawalan cabutan">
        <section className="lucky-control-panel">
          <div className="lucky-panel-heading"><h2><Settings2 aria-hidden="true" />Tetapan cabutan</h2>{configured && !editing && <button type="button" onClick={editTotal} disabled={active || !!draw.pendingId}>Ubah</button>}</div>
          {!configured || editing ? <form onSubmit={event=>void saveTotal(event)} className="lucky-settings">
            <label htmlFor="draw-total">Jumlah pemenang</label>
            <div className="lucky-total-input"><input id="draw-total" type="number" inputMode="numeric" min={Math.max(1,progress.completed)} max={10000} step={1} value={totalInput} onChange={event=>setTotalInput(event.target.value)} placeholder="Contoh: 20" disabled={active || !!draw.pendingId || !session} aria-describedby="draw-total-help" aria-invalid={!!inputError} /></div>
            <p id="draw-total-help">Tetapkan jumlah cabutan untuk sesi ini. Seorang pemenang dipilih setiap kali.</p>
            {inputError && <p className="lucky-field-error" role="alert">{inputError}</p>}
            <div className="lucky-form-actions"><button className="lucky-save" type="submit" disabled={active || !!draw.pendingId || !session}>{draw.working ? 'Menyimpan…' : 'Simpan jumlah'}</button>{editing && <button type="button" onClick={()=>setEditing(false)} disabled={active}>Batal</button>}</div>
          </form> : <div className="lucky-quota"><strong>{progress.total}</strong><span>pemenang untuk sesi ini</span></div>}
          <dl className="lucky-counts"><div><dt>Sudah dicabut</dt><dd>{progress.completed}</dd></div><div><dt>Baki cabutan</dt><dd>{progress.remaining ?? '—'}</dd></div></dl>
          {configured && <progress value={progress.completed} max={progress.total!} aria-label="Kemajuan cabutan" />}
          <p className="lucky-eligible"><Users aria-hidden="true" /><strong>{draw.eligible.length}</strong> peserta layak untuk cabutan seterusnya</p>

          {draw.awaiting && !active && !draw.pendingId ? <div className="lucky-legacy-resolution"><p>Sahkan kehadiran pemenang terdahulu sebelum meneruskan.</p><button type="button" className="lucky-start" onClick={()=>void draw.resolveLegacy(true)}><Check aria-hidden="true" />Sahkan pemenang</button><button type="button" onClick={()=>void draw.resolveLegacy(false)}>Tidak hadir</button></div>
            : <button type="button" className="lucky-start" onClick={()=>void draw.draw()} disabled={draw.loading || active || !session || (!draw.pendingId && (!configured || finished || !draw.eligible.length || editing || !session.status_aktif))}>
              {active ? <Loader2 className="lucky-spinner" aria-hidden="true" /> : draw.pendingId ? <RotateCcw aria-hidden="true" /> : <Play fill="currentColor" aria-hidden="true" />}
              {draw.loading ? 'Memuatkan…' : active ? 'Cabutan berlangsung…' : draw.pendingId ? 'Sambung cabutan' : finished ? 'Cabutan selesai' : 'Mula cabutan'}
            </button>}
          <p className="lucky-save-note">{draw.pendingId && !active ? 'Cabutan belum selesai. Sambung untuk mendapatkan keputusan yang sama.' : finished ? 'Ubah jumlah pemenang jika ingin menambah cabutan.' : !configured ? 'Simpan jumlah pemenang untuk bermula.' : !draw.eligible.length ? 'Tiada peserta layak yang berbaki.' : 'Keputusan dipilih dan disimpan secara automatik.'}</p>
        </section>
        <section className="lucky-mini-history"><div className="lucky-panel-heading"><h2><Trophy aria-hidden="true" />Pemenang terkini</h2><span>{confirmed.length}</span></div>{recent.length ? <ol>{recent.slice(0,3).map(row=><li key={row.id}><strong>{formatDrawNumber(row.no_pasport)}</strong><span>{row.nama_pegawai}<small>{row.bahagian_unit}</small></span></li>)}</ol> : <p>Pemenang pertama akan dipaparkan selepas cabutan.</p>}<button type="button" onClick={()=>setShowHistory(true)}>Lihat semua pemenang</button></section>
      </aside>}
    </div>

    {projector && <section className="lucky-recent" aria-label="Pemenang terkini"><div className="lucky-recent-title"><Trophy aria-hidden="true" /><span>Pemenang<br />terkini</span></div>{recent.length ? recent.map(row=><div className="lucky-recent-person" key={row.id}><strong>{formatDrawNumber(row.no_pasport)}</strong><span>{row.nama_pegawai}</span></div>) : <p>Siapakah pemenang pertama kita?</p>}</section>}
    <footer className="lucky-footer"><span>{projector ? 'Nombor dan nama pemenang dipaparkan selepas setiap cabutan.' : 'Peserta yang sudah hadir layak kecuali yang ditandakan dalam Pengecualian cabutan bertuah. Pemenang terdahulu dikecualikan.'}</span><span>Urus Setia Majlis Pengiktirafan ARPA</span></footer>

    {showHistory && <div className="lucky-history-backdrop" onClick={closeHistory}><section id="lucky-history" className="lucky-history" role="dialog" aria-modal="true" aria-labelledby="lucky-history-title" onClick={event=>event.stopPropagation()}><HistoryDialog draw={draw} onClose={closeHistory} /></section></div>}
  </main>;
}

function HistoryDialog({draw,onClose}: {draw:DrawState;onClose:()=>void}) {
  const close = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const previous = document.activeElement as HTMLElement | null;
    close.current?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const controls = dialog.current?.querySelectorAll<HTMLElement>('button, a, input, [tabindex="0"]');
        if (!controls?.length) return;
        const first = controls[0],last = controls[controls.length-1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown',keydown);
    return ()=>{ document.removeEventListener('keydown',keydown); previous?.focus(); };
  },[onClose]);
  return <div ref={dialog}><header><div><h2 id="lucky-history-title">Senarai pemenang</h2><p>{draw.progress.completed} pemenang direkodkan untuk sesi ini</p></div><button type="button" ref={close} onClick={onClose} aria-label="Tutup senarai pemenang"><X /></button></header><div className="lucky-history-scroll" tabIndex={0}>{draw.winners.length ? <ol>{draw.winners.map(row=><li key={row.id}><strong>{formatDrawNumber(row.no_pasport)}</strong><div><h3>{row.nama_pegawai}</h3><p>{row.bahagian_unit}</p><span>{row.status_pemenang === 'tidak_hadir' ? 'Tidak hadir' : row.status_pemenang === 'menunggu' ? 'Menunggu pengesahan' : 'Pemenang disahkan'}</span></div></li>)}</ol> : <p className="lucky-history-empty">Belum ada pemenang. Mulakan cabutan untuk mengisi senarai ini.</p>}</div></div>;
}
