'use client';

import { useEffect, useId, useRef } from 'react';
import { HALL_LAYOUT, findHallTable, type HallLayout } from '@/lib/hall-layout';

type HallPlanProps = {
  /** The participant's table (raw NO. MEJA value). Highlighted when it matches a layout label. */
  highlight?: string | null;
  layout?: HallLayout;
  /** Optional per-table caption, e.g. preregistered seat counts on the admin plan. */
  captions?: Map<string, string>;
  /** Accessible title for the whole plan. */
  title?: string;
};

export function HallPlan({ highlight, layout = HALL_LAYOUT, captions, title = 'Pelan dewan' }: HallPlanProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const target = findHallTable(highlight, layout);
  const r = layout.tableRadius;
  const { stage, aisle, walkway, door } = layout;
  const aisleX = aisle.x + aisle.width / 2;
  const walkY = walkway.y + walkway.height / 2;

  // On narrow screens the plan scrolls sideways: scroll only as far as needed to show the table, keeping the entrance in view where possible.
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || !target) return;
    const svg = box.querySelector('svg');
    if (!svg) return;
    const scale = svg.clientWidth / layout.width;
    box.scrollLeft = Math.max(0, (target.x + r) * scale + 16 - box.clientWidth);
  }, [target, layout.width, r]);

  // Walking route: door → along the entry walkway → up the centre aisle → across to the table.
  const route = target ? [
    [door.x + door.width, walkY], [aisleX, walkY], [aisleX, target.y],
    [target.x + (target.x < aisleX ? r : -r), target.y],
  ].map(point => point.join(',')).join(' ') : '';
  const calloutY = target && target.y - r - 46 < 0 ? target.y + r + 8 : (target?.y ?? 0) - r - 46;
  const calloutX = target ? Math.min(Math.max(target.x - 70, 10), layout.width - 150) : 0;

  return <figure className="hall-plan">
    <div ref={scrollRef} className="hall-plan-scroll" tabIndex={0} role="region" aria-labelledby={titleId}>
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-labelledby={titleId}>
        <title id={titleId}>{target ? `${title}: meja anda ialah ${target.label}. Masuk melalui pintu di bawah kiri, ikut laluan tengah.` : title}</title>
        <rect x="0" y="0" width={layout.width} height={layout.height} rx="28" className="hall-plan-floor" />
        <rect {...stage} rx="10" className="hall-plan-stage" />
        <text x={stage.x + stage.width / 2} y={stage.y + stage.height / 2 + 10} className="hall-plan-stage-label">{stage.label}</text>
        <rect {...aisle} className="hall-plan-path" />
        <rect {...walkway} className="hall-plan-path" />
        <line x1={aisleX} y1={aisle.y + 10} x2={aisleX} y2={walkY} className="hall-plan-path-line" />
        <line x1={door.x + door.width} y1={walkY} x2={aisleX} y2={walkY} className="hall-plan-path-line" />
        <rect {...door} className="hall-plan-door" />
        <circle cx={door.x + door.width + 22} cy={walkY} r="14" className="hall-plan-entry-dot" />
        <g className="hall-plan-entry" aria-hidden="true">
          <text x={door.x + 4} y={walkway.y + walkway.height + 40}>▲ Anda di sini<tspan className="hall-plan-entry-sub" dx="12">{door.label}</tspan></text>
          <text x={walkway.x + walkway.width} y={walkway.y + walkway.height + 40} textAnchor="end" className="hall-plan-area-label">{walkway.label}</text>
        </g>
        {route && <polyline points={route} className="hall-plan-route" />}
        {layout.tables.map(table => {
          const active = table.label === target?.label;
          const caption = captions?.get(table.label);
          return <g key={table.label} className={'hall-plan-table' + (table.kind === 'vip' ? ' is-vip' : '') + (active ? ' is-active' : '')}>
            {active && <circle cx={table.x} cy={table.y} r={r} className="hall-plan-pulse" />}
            <circle cx={table.x} cy={table.y} r={r} />
            <text x={table.x} y={table.y + (caption ? 2 : 9)} className="hall-plan-table-label">{table.label}</text>
            {caption && <text x={table.x} y={table.y + 24} className="hall-plan-table-caption">{caption}</text>}
          </g>;
        })}
        {target && <g className="hall-plan-callout" aria-hidden="true">
          <rect x={calloutX} y={calloutY} width="140" height="38" rx="19" />
          <text x={calloutX + 70} y={calloutY + 26}>Meja anda</text>
        </g>}
      </svg>
    </div>
    <figcaption className="hall-plan-legend">
      <span><i className="is-vip" aria-hidden="true" />Meja VIP</span>
      <span><i aria-hidden="true" />Meja biasa</span>
      {target && <span><i className="is-active" aria-hidden="true" />Meja anda ({target.label})</span>}
      <span className="hall-plan-note">Pelan sementara · tidak mengikut skala</span>
    </figcaption>
  </figure>;
}
