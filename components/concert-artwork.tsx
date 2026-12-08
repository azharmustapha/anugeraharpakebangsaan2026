import { Award, Trophy } from 'lucide-react';

export function MusicWave() {
  return <span className="music-wave ceremony-rule" aria-hidden="true"><i /><Award /><i /></span>;
}

export function ConcertArtwork() {
  return <div className="concert-artwork ceremony-emblem" aria-hidden="true"><Trophy strokeWidth={1} /><span>ARPA 2026</span></div>;
}

export function ConcertRibbon() {
  return <div className="concert-ribbon"><span><Award aria-hidden="true" />Majlis Pengiktirafan ARPA 2026</span><MusicWave /><span>Mengiktiraf kecemerlangan.</span></div>;
}
