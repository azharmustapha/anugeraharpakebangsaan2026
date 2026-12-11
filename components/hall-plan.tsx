'use client';

import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Minus, Plus, Maximize2 } from 'lucide-react';
import { HALL_LAYOUT, findHallTable, hallRoute, hallTableLocation, type HallLayout } from '@/lib/hall-layout';

type HallPlanProps = {
  /** The participant's table (raw NO. MEJA value). Highlighted when it matches a layout label. */
  highlight?: string | null;
  layout?: HallLayout;
  /** Optional per-table caption, e.g. preregistered seat counts on the admin plan. */
  captions?: Map<string, string>;
  /** Accessible title for the whole plan. */
  title?: string;
};

const CHAIRS = 10;
const ZOOMS = [1, 1.5, 2, 3];

export function HallPlan({ highlight, layout = HALL_LAYOUT, captions, title = 'Pelan dewan' }: HallPlanProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [zoom, setZoom] = useState(0);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `${uid}-title`, descId = `${uid}-desc`;
  const id = (name: string) => `${uid}-${name}`;
  const target = findHallTable(highlight, layout);
  const location = target ? hallTableLocation(target, layout) : null;
  const r = layout.tableRadius;
  const { areas, carpet, entrance } = layout;
  const carpetX = carpet.up.x + carpet.up.width / 2;
  const chairs = Array.from({ length: CHAIRS }, (_, i) => {
    const angle = (i / CHAIRS) * Math.PI * 2;
    return [Math.round(Math.cos(angle) * (r + 8) * 10) / 10, Math.round(Math.sin(angle) * (r + 8) * 10) / 10] as const;
  });

  // Keep the participant's table in the middle of the view, also after zooming.
  useEffect(() => {
    const box = scrollRef.current;
    const svg = box?.querySelector('svg');
    if (!box || !svg || !target) return;
    const scale = svg.clientWidth / layout.width;
    box.scrollLeft = Math.max(0, target.x * scale - box.clientWidth / 2);
    box.scrollTop = Math.max(0, target.y * scale - box.clientHeight / 2);
  }, [target, layout.width, zoom]);

  // Drag to pan with a mouse; touch screens already scroll natively.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const box = scrollRef.current;
    if (!box || event.pointerType !== 'mouse' || event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop };
    box.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const box = scrollRef.current;
    if (!box || !drag.current) return;
    box.scrollLeft = drag.current.left - (event.clientX - drag.current.x);
    box.scrollTop = drag.current.top - (event.clientY - drag.current.y);
  };
  const endDrag = () => { drag.current = null; };

  // Walking route: entrance → up the red carpet → between the rows to the table.
  const route = target ? hallRoute(target, layout).map(point => point.join(',')).join(' ') : '';
  const calloutAbove = target ? target.y - r - 76 >= 0 : true;
  const calloutY = target ? (calloutAbove ? target.y - r - 76 : target.y + r + 24) : 0;
  const calloutX = target ? Math.min(Math.max(target.x - 100, 12), layout.width - 212) : 0;
  const svgStyle = { '--hall-zoom': ZOOMS[zoom] } as CSSProperties;

  return <figure className="hall-plan">
    {target && location && <div className="hall-plan-locator">
      <div className="hall-plan-locator-number"><span>Meja</span><strong>{target.label}</strong></div>
      <div className="hall-plan-locator-text"><p className="hall-plan-locator-area">{location.area}</p><p>{location.directions}</p></div>
    </div>}

    <div className="hall-plan-frame">
      <div className="hall-plan-toolbar">
        <p>{title}</p>
        <div className="hall-plan-zoom" role="group" aria-label="Zum pelan">
          <button type="button" onClick={() => setZoom(value => Math.max(0, value - 1))} disabled={zoom === 0} aria-label="Zum keluar"><Minus aria-hidden="true" /></button>
          <span aria-live="polite">{Math.round(ZOOMS[zoom] * 100)}%</span>
          <button type="button" onClick={() => setZoom(value => Math.min(ZOOMS.length - 1, value + 1))} disabled={zoom === ZOOMS.length - 1} aria-label="Zum masuk"><Plus aria-hidden="true" /></button>
          <button type="button" onClick={() => setZoom(0)} disabled={zoom === 0} aria-label="Muat pelan penuh"><Maximize2 aria-hidden="true" /></button>
        </div>
      </div>
      <div ref={scrollRef} className={'hall-plan-scroll' + (zoom ? ' is-zoomed' : '')} tabIndex={0} role="region" aria-labelledby={titleId}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
        <svg viewBox={`0 0 ${layout.width} ${layout.height}`} style={svgStyle} role="img" aria-labelledby={titleId} aria-describedby={location ? descId : undefined} className={target ? 'has-target' : undefined}>
          <title id={titleId}>{target ? `${title}: meja anda ialah ${target.label}.` : title}</title>
          {location && <desc id={descId}>{location.directions}</desc>}
          <defs>
            <radialGradient id={id('floor')} cx="50%" cy="45%" r="75%">
              <stop offset="0" stopColor="#182b4d" /><stop offset="1" stopColor="#0b1628" />
            </radialGradient>
            <pattern id={id('grid')} width="60" height="60" patternUnits="userSpaceOnUse">
              <path d="M60 0H0V60" fill="none" stroke="rgba(229,213,174,.05)" strokeWidth="2" />
            </pattern>
            <linearGradient id={id('stage')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#e8d096" /><stop offset=".55" stopColor="#c9aa63" /><stop offset="1" stopColor="#a8873f" />
            </linearGradient>
            <linearGradient id={id('screen')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#4a86e0" /><stop offset="1" stopColor="#1c4592" />
            </linearGradient>
            <linearGradient id={id('carpet')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8a1b29" /><stop offset=".5" stopColor="#ad2c3f" /><stop offset="1" stopColor="#8a1b29" />
            </linearGradient>
            <radialGradient id={id('active')} cx="40%" cy="35%" r="70%">
              <stop offset="0" stopColor="#f6e4b0" /><stop offset="1" stopColor="#c9a24e" />
            </radialGradient>
            <filter id={id('glow')} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="7" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          <rect x="0" y="0" width={layout.width} height={layout.height} rx="24" fill={`url(#${id('floor')})`} />
          <rect x="0" y="0" width={layout.width} height={layout.height} rx="24" fill={`url(#${id('grid')})`} />
          <rect x="5" y="5" width={layout.width - 10} height={layout.height - 10} rx="20" className="hall-plan-wall" />

          {areas.map((area, index) => {
            const upright = area.height > area.width * 2;
            const cx = area.x + area.width / 2, cy = area.y + area.height / 2;
            const fill = area.kind === 'stage' ? `url(#${id('stage')})` : area.kind === 'screen' ? `url(#${id('screen')})` : undefined;
            return <g key={index} className={`hall-plan-area is-${area.kind}`} filter={area.kind === 'screen' ? `url(#${id('glow')})` : undefined}>
              <rect x={area.x} y={area.y} width={area.width} height={area.height} rx={area.kind === 'screen' ? 6 : 12} style={fill ? { fill } : undefined} />
              <text x={cx} y={cy} dominantBaseline="central" transform={upright ? `rotate(-90 ${cx} ${cy})` : undefined}>{area.label}</text>
            </g>;
          })}

          <g className="hall-plan-carpet">
            <rect {...carpet.across} fill={`url(#${id('carpet')})`} />
            <rect {...carpet.up} fill={`url(#${id('carpet')})`} />
            <path d={`M${carpet.across.x} ${carpet.across.y}H${carpet.up.x + carpet.up.width}V${carpet.up.y + carpet.up.height}M${carpet.up.x} ${carpet.up.y + carpet.up.height}V${carpet.across.y + carpet.across.height}H${carpet.across.x}`} className="hall-plan-carpet-edge" />
          </g>

          <rect {...entrance} rx="4" className="hall-plan-door" />
          <g className="hall-plan-entry" aria-hidden="true">
            <path d={`M${carpetX} ${entrance.y - 10}c-14-17-21-27-21-37a21 21 0 1 1 42 0c0 10-7 20-21 37z`} className="hall-plan-pin" />
            <circle cx={carpetX} cy={entrance.y - 47} r="7.5" className="hall-plan-pin-dot" />
            <text x={entrance.x + entrance.width + 22} y={entrance.y - 40}>Anda di sini</text>
            <text x={entrance.x + entrance.width + 22} y={entrance.y - 14} className="hall-plan-entry-sub">{entrance.label}</text>
          </g>

          {route && <g className="hall-plan-route" aria-hidden="true">
            <polyline points={route} className="hall-plan-route-casing" />
            <polyline points={route} className="hall-plan-route-line" />
          </g>}

          {layout.tables.map(table => {
            const active = table.label === target?.label;
            const caption = captions?.get(table.label);
            return <g key={table.label} className={'hall-plan-table' + (table.kind === 'vip' ? ' is-vip' : '') + (active ? ' is-active' : '')}>
              {chairs.map(([dx, dy], i) => <circle key={i} cx={table.x + dx} cy={table.y + dy} r="4" className="hall-plan-chair" />)}
              {active && <circle cx={table.x} cy={table.y} r={r} className="hall-plan-pulse" />}
              <circle cx={table.x} cy={table.y} r={r} className="hall-plan-top" style={active ? { fill: `url(#${id('active')})` } : undefined} filter={active ? `url(#${id('glow')})` : undefined} />
              <text x={table.x} y={table.y + (caption ? -3 : 7)} className="hall-plan-table-label">{table.label}</text>
              {caption && <text x={table.x} y={table.y + 15} className="hall-plan-table-caption">{caption}</text>}
            </g>;
          })}

          {target && <g className="hall-plan-callout" aria-hidden="true">
            <path d={calloutAbove ? `M${target.x - 11} ${calloutY + 50}l11 14l11-14z` : `M${target.x - 11} ${calloutY + 2}l11-14l11 14z`} />
            <rect x={calloutX} y={calloutY} width="200" height="52" rx="26" />
            <text x={calloutX + 100} y={calloutY + 34}>Meja anda · {target.label}</text>
          </g>}
        </svg>
      </div>
    </div>

    <figcaption className="hall-plan-legend">
      <span><i className="is-vip" aria-hidden="true" />Meja VVIP</span>
      <span><i aria-hidden="true" />Meja tetamu</span>
      <span><i className="is-carpet" aria-hidden="true" />Karpet merah</span>
      {target && <span><i className="is-active" aria-hidden="true" />Meja anda</span>}
      <span className="hall-plan-note">Dewan 61.8 m × 32.4 m · pelan cadangan, tidak mengikut skala · zum atau seret pelan untuk melihat bahagian lain</span>
    </figcaption>
  </figure>;
}
