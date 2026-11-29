export const metadata = { title: "Impressum — HowTo" };

export default function Impressum() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 leading-relaxed text-soft">
      <h1 className="mb-6 font-display text-4xl font-extrabold text-paper">Impressum</h1>
      <p>Angaben gemäß § 5 DDG</p>
      <p className="mt-4">[YOUR FULL NAME]<br />[STREET AND NUMBER]<br />[POSTCODE CITY]<br />Germany</p>
      <p className="mt-4">E-Mail: [YOUR CONTACT EMAIL]</p>
    </main>
  );
}
