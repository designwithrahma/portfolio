import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";
import { supabase, isCmsConfigured } from "@/cms/supabase";
import { AdminWorkspace } from "./AdminWorkspace";
import { AdminPreview } from "./AdminPreview";
import { PasswordRecovery } from "./PasswordRecovery";

function usePrivateAdminMetadata(title: string) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = !robots;
    if (!robots) {
      robots = document.createElement("meta");
      robots.name = "robots";
      document.head.appendChild(robots);
    }
    const previousRobots = robots.content;
    robots.content = "noindex,nofollow,noarchive";
    return () => {
      document.title = previousTitle;
      if (robots) {
        if (created) robots.remove();
        else robots.content = previousRobots;
      }
    };
  }, [title]);
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-full items-center justify-center overflow-y-auto bg-[#e9e8e3] px-4 py-10 text-[#202023] sm:px-8">
      <section className="w-full max-w-[460px] rounded-[18px] border border-black/10 bg-[#f7f6f2] p-6 shadow-[0_18px_60px_rgba(0,0,0,.12)] sm:p-8">
        {children}
      </section>
    </main>
  );
}

function SetupRequired() {
  return (
    <Panel>
      <div className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white">
        <LockKeyhole size={19} aria-hidden="true" />
      </div>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">Owner Control Center</h1>
      <p className="mt-2 text-sm leading-6 text-black/65">
        The secure content service has not been connected to this deployment. No local or demo login is provided.
      </p>
      <div className="mt-6 rounded-xl border border-black/10 bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-[.14em] text-black/55">Required configuration</p>
        <ul className="mt-3 space-y-2 font-mono text-xs text-black/75">
          <li>VITE_SUPABASE_URL</li>
          <li>VITE_SUPABASE_ANON_KEY</li>
          <li>Owner account + database migration</li>
        </ul>
      </div>
      <p className="mt-5 text-xs leading-5 text-black/55">
        Follow <code className="rounded bg-black/5 px-1.5 py-0.5">docs/deployment-guide.md</code> to connect a Supabase project. A service-role key is never accepted by the browser.
      </p>
      <a href="/" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg border border-black/10 bg-white px-4 text-sm font-medium hover:bg-black/[.03]">
        <ArrowLeft size={15} /> Back to portfolio
      </a>
    </Panel>
  );
}

function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setMessage("Sign-in failed. Check your email and password, then try again.");
      setBusy(false);
      return;
    }
    setPassword("");
    onSignedIn();
  };

  const resetPassword = async () => {
    if (!supabase || !email.trim() || busy) {
      setMessage("Enter your account email first to request a reset link.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/admin`,
    });
    setMessage(error ? "A reset link could not be sent. Contact the project administrator." : "If this account is registered, a password-reset link has been sent.");
    setBusy(false);
  };

  return (
    <Panel>
      <div className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white">
        <LockKeyhole size={19} aria-hidden="true" />
      </div>
      <p className="mt-6 font-mono text-[11px] uppercase tracking-[.18em] text-black/45">Designwithrahma · Private</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Sign in to manage your site</h1>
      <p className="mt-2 text-sm leading-6 text-black/60">Owner accounts are provisioned manually. There is no public registration.</p>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <label className="block text-sm font-medium">
          Email address
          <input
            autoComplete="username"
            autoCapitalize="none"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1.5 h-11 w-full rounded-lg border border-black/15 bg-white px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-black/60"
          />
        </label>
        <label className="block text-sm font-medium">
          Password
          <input
            autoComplete="current-password"
            type="password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1.5 h-11 w-full rounded-lg border border-black/15 bg-white px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-black/60"
          />
        </label>
        {message && <p role="status" className="rounded-lg bg-black/[.045] p-3 text-sm leading-5 text-black/70">{message}</p>}
        <button disabled={busy} className="min-h-11 w-full rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white hover:bg-black disabled:opacity-55">
          {busy ? "Working…" : "Sign in"}
        </button>
      </form>
      <button type="button" disabled={busy} onClick={resetPassword} className="mt-4 min-h-11 w-full text-sm font-medium text-black/60 underline underline-offset-4 hover:text-black">
        Send a password reset link
      </button>
      <a href="/" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm text-black/55 hover:text-black">
        <ArrowLeft size={14} /> Back to portfolio
      </a>
    </Panel>
  );
}

function AccessDenied({ onSignOut, detail }: { onSignOut: () => void; detail: string }) {
  return (
    <Panel>
      <div className="grid h-11 w-11 place-items-center rounded-xl border border-black/10 bg-white">
        <ShieldCheck size={20} aria-hidden="true" />
      </div>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">Owner access not enabled</h1>
      <p className="mt-2 text-sm leading-6 text-black/65">Your account signed in, but the database did not grant owner permissions. No editor controls are shown.</p>
      <p role="status" className="mt-4 rounded-lg border border-black/10 bg-white p-3 text-xs leading-5 text-black/60">{detail}</p>
      <button onClick={onSignOut} className="mt-5 min-h-11 rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white">Sign out</button>
    </Panel>
  );
}

export function AdminApp() {
  usePrivateAdminMetadata("Owner Control Center · Designwithrahma");
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [ownerCheckNonce, setOwnerCheckNonce] = useState(0);
  const [ownerState, setOwnerState] = useState<"checking" | "owner" | "denied" | "error">("checking");
  const [ownerDetail, setOwnerDetail] = useState("");

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
      if (event === "SIGNED_OUT") setRecoveryMode(false);
      setOwnerState("checking");
      setOwnerDetail("");
    });
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setAuthReady(true);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!session || !supabase) return;
    let active = true;
    setOwnerState("checking");
    void supabase.rpc("is_portfolio_owner").then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setOwnerState("error");
        setOwnerDetail("The database migration is missing or the owner-check function is unavailable. Complete the setup guide, then sign in again.");
      } else if (data === true) {
        setOwnerState("owner");
      } else {
        setOwnerState("denied");
        setOwnerDetail("This signed-in account is not listed in portfolio_owners. Only the designated owner can use this control center.");
      }
    });
    return () => { active = false; };
  }, [ownerCheckNonce, session]);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setSession(null);
    setRecoveryMode(false);
    setOwnerState("checking");
  }, []);

  if (!isCmsConfigured || !supabase) return <SetupRequired />;
  if (!authReady) return <Panel><p role="status" className="text-sm text-black/65">Checking secure session…</p></Panel>;
  if (!session) return <SignIn onSignedIn={() => setAuthReady(true)} />;
  if (recoveryMode) return <PasswordRecovery onComplete={() => { setRecoveryMode(false); setOwnerCheckNonce((value) => value + 1); }} onCancel={() => void signOut()} />;
  if (ownerState === "checking") return <Panel><p role="status" className="text-sm text-black/65">Verifying owner permissions…</p></Panel>;
  if (ownerState !== "owner") return <AccessDenied onSignOut={() => void signOut()} detail={ownerDetail || "Owner verification failed."} />;
  return <AdminWorkspace session={session} onSignOut={() => void signOut()} />;
}

export function AdminPreviewRoute() {
  usePrivateAdminMetadata("Preview · Designwithrahma");
  return <AdminPreview />;
}
