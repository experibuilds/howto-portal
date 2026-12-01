// Every admin page opens with what it is for and what to look at first (#1).
export default function PageHeader({ title, purpose, look, actions }: { title: string; purpose: string; look?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-1 text-soft">{purpose}</p>
        {look && (
          <p className="mt-3 inline-flex gap-2 rounded-2xl border border-lantern/25 bg-lantern/[0.06] px-3 py-2 text-sm text-paper">
            <span className="font-mono text-[11px] uppercase tracking-wider text-lantern">Look at</span>{look}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Section({ id, title, blurb, children }: { id?: string; title: string; blurb?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-4">
      <div>
        <h2 className="font-display text-2xl font-extrabold">{title}</h2>
        {blurb && <p className="max-w-3xl text-sm text-soft">{blurb}</p>}
      </div>
      {children}
    </section>
  );
}
