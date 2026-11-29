export const metadata = { title: "Privacy — HowTo" };

export default function Privacy() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 leading-relaxed text-soft">
      <h1 className="mb-6 font-display text-4xl font-extrabold text-paper">Privacy</h1>
      <p className="mb-4">Draft — to be completed and reviewed before launch.</p>
      <h2 className="mt-8 font-display text-xl font-semibold text-paper">What we store</h2>
      <p>Your questions, the answers we gave, and the feedback you send, linked to an anonymous app account or device id; your email if you join the waitlist. We use this to answer you and to improve HowTo’s answers. We don’t sell data and show no ads.</p>
      <h2 className="mt-8 font-display text-xl font-semibold text-paper">Your rights</h2>
      <p>You can delete everything linked to your account from inside the app at any time. For other requests contact [YOUR CONTACT EMAIL].</p>
      <h2 className="mt-8 font-display text-xl font-semibold text-paper">Processors</h2>
      <p>Supabase (database, EU – Frankfurt), Vercel (hosting), Sentry (error reports, EU), and AI/search providers that process the text of your question: Groq, Google Gemini, OpenRouter, Keenable, Tavily, Exa.</p>
    </main>
  );
}
