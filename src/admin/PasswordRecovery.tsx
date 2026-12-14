import { useState, type FormEvent } from "react";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { supabase } from "@/cms/supabase";

export function PasswordRecovery({ onComplete, onCancel }: { onComplete: () => void; onCancel: () => void }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || busy) return;
    if (password.length < 12) {
      setMessage("Choose a password with at least 12 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("The two passwords do not match.");
      return;
    }
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setMessage("The password could not be updated. Request a new recovery link and try again.");
      return;
    }
    setPassword("");
    setConfirmPassword("");
    onComplete();
  };

  return (
    <main className="flex min-h-full items-center justify-center overflow-y-auto bg-[#e9e8e3] px-4 py-10 text-[#202023] sm:px-8">
      <section className="w-full max-w-[460px] rounded-[18px] border border-black/10 bg-[#f7f6f2] p-6 shadow-[0_18px_60px_rgba(0,0,0,.12)] sm:p-8">
        <div className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white"><LockKeyhole size={19} aria-hidden="true" /></div>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Choose a new password</h1>
        <p className="mt-2 text-sm leading-6 text-black/65">Use at least 12 characters. Your password is updated with Supabase Auth.</p>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="block text-sm font-medium">New password<input autoComplete="new-password" type="password" required minLength={12} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-black/15 bg-white px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-black/60" /></label>
          <label className="block text-sm font-medium">Confirm new password<input autoComplete="new-password" type="password" required minLength={12} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-black/15 bg-white px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-black/60" /></label>
          {message && <p role="alert" className="rounded-lg bg-black/[.045] p-3 text-sm leading-5 text-black/70">{message}</p>}
          <button disabled={busy} className="min-h-11 w-full rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white disabled:opacity-55">{busy ? "Updating…" : "Update password"}</button>
        </form>
        <button type="button" onClick={onCancel} className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm text-black/55 hover:text-black"><ArrowLeft size={14} /> Sign out</button>
      </section>
    </main>
  );
}
