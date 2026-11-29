// Small, dependency-free SVG charts in the Lantern palette.
// Single series each (no legend needed; the title names it), recessive grid, hover tooltips via <title>.

type Point = { label: string; value: number; note?: string };

export function BarChart({ title, data, format = (v: number) => String(v), height = 160 }: { title: string; data: Point[]; format?: (v: number) => string; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 640;
  const pad = { l: 36, r: 8, t: 10, b: 22 };
  const bw = data.length ? (w - pad.l - pad.r) / data.length : 0;
  const y = (v: number) => pad.t + (height - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, max / 2, max].map((t) => Math.round(t));
  return (
    <figure className="card">
      <figcaption className="label mb-3">{title}</figcaption>
      {data.length === 0 ? <p className="py-10 text-center text-muted">No data yet.</p> : (
        <svg viewBox={`0 0 ${w} ${height}`} className="w-full" role="img" aria-label={title}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="#262934" strokeWidth="1" />
              <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#9A9890" fontFamily="var(--font-mono)">{format(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = pad.l + i * bw + 1;
            const top = y(d.value);
            const h = Math.max(0, height - pad.b - top);
            return (
              <g key={d.label}>
                <rect x={pad.l + i * bw} y={pad.t} width={bw} height={height - pad.t - pad.b} fill="transparent">
                  <title>{`${d.label}: ${format(d.value)}${d.note ? ` · ${d.note}` : ""}`}</title>
                </rect>
                {h > 0 && <path d={`M${x},${height - pad.b} V${top + 4} q0,-4 4,-4 h${Math.max(0, bw - 10)} q4,0 4,4 V${height - pad.b} Z`} fill="#FFB547" pointerEvents="none" />}
                {(i === 0 || i === data.length - 1 || data.length <= 10) && (
                  <text x={x + (bw - 2) / 2} y={height - 6} textAnchor="middle" fontSize="10" fill="#9A9890" fontFamily="var(--font-mono)">{d.label}</text>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </figure>
  );
}

export function LineChart({ title, data, format = (v: number) => String(v), max: fixedMax, height = 160 }: { title: string; data: Point[]; format?: (v: number) => string; max?: number; height?: number }) {
  const max = fixedMax ?? Math.max(1, ...data.map((d) => d.value));
  const w = 640;
  const pad = { l: 36, r: 12, t: 10, b: 22 };
  const step = data.length > 1 ? (w - pad.l - pad.r) / (data.length - 1) : 0;
  const x = (i: number) => pad.l + i * step;
  const y = (v: number) => pad.t + (height - pad.t - pad.b) * (1 - v / max);
  const path = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.value)}`).join(" ");
  return (
    <figure className="card">
      <figcaption className="label mb-3">{title}</figcaption>
      {data.length === 0 ? <p className="py-10 text-center text-muted">No data yet.</p> : (
        <svg viewBox={`0 0 ${w} ${height}`} className="w-full" role="img" aria-label={title}>
          {[0, max / 2, max].map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="#262934" strokeWidth="1" />
              <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#9A9890" fontFamily="var(--font-mono)">{format(t)}</text>
            </g>
          ))}
          <path d={path} fill="none" stroke="#5FD39A" strokeWidth="2" strokeLinejoin="round" />
          {data.map((d, i) => (
            <g key={d.label}>
              <circle cx={x(i)} cy={y(d.value)} r="4" fill="#5FD39A" stroke="#15171E" strokeWidth="2" />
              <circle cx={x(i)} cy={y(d.value)} r="12" fill="transparent"><title>{`${d.label}: ${format(d.value)}${d.note ? ` · ${d.note}` : ""}`}</title></circle>
              {(i === 0 || i === data.length - 1) && (
                <text x={x(i)} y={height - 6} textAnchor="middle" fontSize="10" fill="#9A9890" fontFamily="var(--font-mono)">{d.label}</text>
              )}
            </g>
          ))}
        </svg>
      )}
    </figure>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card flex flex-col gap-1">
      <span className="label">{label}</span>
      <span className="font-mono text-3xl font-semibold">{value}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}
