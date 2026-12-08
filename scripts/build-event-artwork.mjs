import { readFile, writeFile } from 'node:fs/promises';

// Self-contained artwork preserves the image redraw used by PNG/PDF card exports.
const background = (await readFile(new URL('../public/arpa-batik.webp', import.meta.url))).toString('base64');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="2400" height="889" viewBox="0 0 2400 889">
<title>Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026</title>
<image width="2400" height="889" preserveAspectRatio="xMidYMid slice" xlink:href="data:image/webp;base64,${background}"/>
<path fill="#081526" opacity=".22" d="M0 0h2400v889H0z"/>
<g fill="none" stroke="#b89a56"><path opacity=".5" d="M45 45h2310v799H45z"/><path d="M300 270h160M760 270h160"/></g>
<text x="610" y="280" text-anchor="middle" fill="#e5d5ae" font-family="Georgia,serif" font-size="35">✦</text>
<text x="610" y="418" text-anchor="middle" fill="#faf8f1" font-family="Georgia,serif" font-size="84">Majlis Pengiktirafan</text>
<text x="610" y="527" text-anchor="middle" fill="#faf8f1" font-family="Georgia,serif" font-size="78">ARPA Tahun 2026</text>
<text x="610" y="639" text-anchor="middle" fill="#e5d5ae" font-family="Arial,sans-serif" font-size="25" letter-spacing="2">Agenda Reformasi Perkhidmatan Awam</text>
</svg>`;
await writeFile(new URL('../public/arpa-invitation.svg', import.meta.url), svg);
console.log('Prepared self-contained ARPA invitation artwork.');
