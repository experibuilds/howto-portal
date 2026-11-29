import Waitlist from "./waitlist-form";

const steps = [
  ["01 · Ask", "Type it like you’d say it", "English, German, Urdu or Roman Urdu. At most one quick question back."],
  ["02 · We look locally", "The places locals use", "Kleinanzeigen, idealo, gutefrage, OLX, Daraz, PakWheels, Zameen, official portals and more."],
  ["03 · One pick", "With the scores shown", "Price against the local market, trust, freshness and distance — plus two alternatives."],
];

const regions = [
  { label: "All of Germany", name: "Germany", langs: "English and German", cities: ["Berlin", "Hamburg", "München", "Köln", "Frankfurt"], light: true },
  { label: "All of Pakistan", name: "Pakistan", langs: "English, Urdu and Roman Urdu", cities: ["Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad"], light: false },
];

function Mark() {
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-paper" aria-hidden="true">
      <span className="h-2.5 w-2.5 rounded-full bg-lantern" />
    </span>
  );
}

export default function Landing() {
  return (
    <main className="mx-auto max-w-6xl px-6">
      <nav className="flex flex-wrap items-center justify-between gap-4 py-7">
        <a href="#top" className="flex items-center gap-2.5">
          <Mark />
          <span className="font-display text-[26px] font-extrabold tracking-tight">howto</span>
        </a>
        <div className="flex flex-wrap items-center gap-6 text-[15px]">
          <a href="#how" className="hover:text-lantern">How it works</a>
          <a href="#regions" className="hover:text-lantern">Where</a>
          <a href="#waitlist" className="rounded-full bg-paper px-5 py-2.5 font-semibold text-night hover:bg-lantern">Join the waitlist</a>
        </div>
      </nav>

      <section id="top" className="grid items-center gap-12 py-16 md:grid-cols-[1.2fr_1fr] md:py-24">
        <div className="flex flex-col gap-6">
          <span className="label !text-lantern">Germany · Pakistan — coming soon</span>
          <h1 className="font-display text-[clamp(48px,7vw,92px)] font-extrabold leading-[0.95] tracking-[-0.04em]">
            Doing it for<br />the first time?<br /><span className="text-lantern">Get the one answer.</span>
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-soft">
            Buy, sell, rent, borrow, sort out paperwork or start something. HowTo checks the local marketplaces, forums and
            official sites and gives you one best option near you — with the scores to prove it.
          </p>
          <div id="waitlist"><Waitlist /></div>
          <div className="flex flex-wrap gap-2.5 text-sm text-muted">
            <span className="rounded-2xl border border-line px-4 py-3">App Store · soon</span>
            <span className="rounded-2xl border border-line px-4 py-3">Google Play · soon</span>
          </div>
        </div>

        <div className="flex justify-center">
          <div className="w-[320px] rotate-3 rounded-[44px] border border-line bg-slate p-[18px]">
            <span className="inline-block rounded-2xl bg-lantern px-3 py-1.5 font-mono text-xs font-semibold tracking-wider text-night">THE PICK</span>
            <div className="mt-3 h-40 rounded-3xl bg-slate-2" aria-hidden="true" />
            <div className="mt-3 flex items-center gap-3">
              <svg width="64" height="64" viewBox="0 0 100 100" role="img" aria-label="Score 92 of 100">
                <circle cx="50" cy="50" r="42" fill="none" stroke="#262934" strokeWidth="10" />
                <circle cx="50" cy="50" r="42" fill="none" stroke="#FFB547" strokeWidth="10" strokeLinecap="round" strokeDasharray="264" strokeDashoffset="21" transform="rotate(-90 50 50)" />
                <text x="50" y="59" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="28" fontWeight="600" fill="#F3EFE6">92</text>
              </svg>
              <div>
                <div className="font-display text-[22px] font-extrabold">28″ city bike</div>
                <div className="font-mono text-2xl font-semibold text-lantern">€45</div>
              </div>
            </div>
            <div className="mt-2 text-sm font-semibold text-fair">€155 under the Berlin median</div>
          </div>
        </div>
      </section>

      <section id="how" className="flex flex-col gap-8 border-t border-slate-2 py-16">
        <h2 className="font-display text-[clamp(36px,4.5vw,56px)] font-extrabold tracking-[-0.03em]">Not ten links. Not an essay.</h2>
        <div className="grid gap-5 md:grid-cols-3">
          {steps.map(([k, t, d]) => (
            <div key={k} className="card flex flex-col gap-3 p-7">
              <span className="font-mono text-sm font-semibold text-lantern">{k.toUpperCase()}</span>
              <div className="font-display text-2xl font-semibold">{t}</div>
              <p className="leading-relaxed text-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="regions" className="grid gap-5 py-16 md:grid-cols-2">
        {regions.map((r) => (
          <div key={r.name} className={`flex flex-col gap-3 rounded-[32px] p-9 text-night ${r.light ? "bg-paper" : "bg-lantern"}`}>
            <span className="font-mono text-[13px] font-semibold tracking-[0.1em]">{r.label.toUpperCase()}</span>
            <div className="font-display text-[44px] font-extrabold tracking-[-0.03em]">{r.name}</div>
            <p className="text-[#3A3B40]">Answers for your city, in {r.langs}.</p>
            <div className="flex flex-wrap gap-2 text-sm">
              {r.cities.map((c) => (
                <span key={c} className={`rounded-xl px-3 py-1.5 ${r.light ? "bg-[#E4DED1]" : "bg-[#F2C77E]"}`}>{c}</span>
              ))}
              <span className="rounded-xl border border-current/30 px-3 py-1.5">+ every city</span>
            </div>
          </div>
        ))}
      </section>

      <footer className="flex flex-wrap justify-between gap-4 border-t border-slate-2 py-8 text-sm text-muted">
        <span>howto — free, no ads, built to earn your trust.</span>
        <div className="flex gap-5"><a href="/privacy" className="hover:text-paper">Privacy</a><a href="/impressum" className="hover:text-paper">Impressum</a></div>
      </footer>
    </main>
  );
}
