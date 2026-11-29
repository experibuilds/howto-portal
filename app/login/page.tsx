"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"password" | "mfa">("password");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const sb = supabaseBrowser();
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      setError("Wrong email or password.");
      setBusy(false);
      return;
    }
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      const { data: f } = await sb.auth.mfa.listFactors();
      setFactorId(f?.totp?.[0]?.id ?? null);
      setStep("mfa");
      setBusy(false);
      return;
    }
    router.replace("/admin");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true);
    const { error } = await supabaseBrowser().auth.mfa.challengeAndVerify({ factorId, code });
    if (error) {
      setError("That code didn’t work.");
      setBusy(false);
      return;
    }
    router.replace("/admin");
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-paper"><span className="h-2.5 w-2.5 rounded-full bg-lantern" /></span>
          <span className="font-display text-2xl font-extrabold">howto admin</span>
        </div>
        {step === "password" ? (
          <form onSubmit={signIn} className="flex flex-col gap-3">
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="username" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
            <label className="label mt-2" htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete="current-password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="btn-primary mt-4" disabled={busy}>Sign in</button>
          </form>
        ) : (
          <form onSubmit={verify} className="flex flex-col gap-3">
            <label className="label" htmlFor="code">6-digit code from your authenticator</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" required className="input font-mono tracking-[0.3em]" value={code} onChange={(e) => setCode(e.target.value)} />
            <button className="btn-primary mt-4" disabled={busy}>Verify</button>
          </form>
        )}
        {error && <p className="mt-4 text-sm text-bad">{error}</p>}
      </div>
    </main>
  );
}
