import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, Mail, Eye, EyeOff } from "lucide-react";
import { useAuthentication } from "@/context/CurrentUserContext";
import { ScholarivoAuthNotice, ScholarivoAuthShell } from "@/components/auth/ScholarivoAuthShell";
import { isValidEmail, safeAuthenticationReturnTo } from "@/lib/authentication";
import { requiresScholarOnboarding } from "@/lib/onboarding";

const academicCapabilities = ["Publications Manager", "Research Metrics", "Share Studio", "Scholar Network"];

export function AdminLogin() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const authentication = useAuthentication();
  const { signIn, signInDemo, mode, isLoading, isAuthenticated, configurationError } = authentication;
  const [showPass, setShowPass] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  const getReturnTo = () => safeAuthenticationReturnTo(searchParams.get("returnTo"));
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError("");
    const nextErrors: { email?: string; password?: string } = {};
    if (!isValidEmail(email)) nextErrors.email = "Enter a valid email address.";
    if (!password) nextErrors.password = "Enter your password.";
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSubmitting(true);
    try {
      const result = await signIn(email.trim(), password);
      if (result.ok) navigate(getReturnTo(), { replace: true });
      else setError(result.message || "The email or password is incorrect.");
    } finally {
      setSubmitting(false);
    }
  };
  const handleDemoLogin = async () => {
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const result = await signInDemo();
      if (result.ok) navigate(getReturnTo(), { replace: true });
      else setError(result.message || "Demo sign-in is unavailable.");
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading && !submitting) return <ScholarivoAuthShell title="Restoring your session" description="Scholarivo is securely checking your account."><p role="status" className="text-sm text-muted-foreground">Please wait…</p></ScholarivoAuthShell>;
  if (isAuthenticated) return <Navigate to={requiresScholarOnboarding({ authenticated: true, role: authentication.accountRole, status: authentication.scholar?.onboardingStatus }) ? "/onboarding" : getReturnTo()} replace />;

  return (
    <ScholarivoAuthShell
      title="Welcome back"
      description="Sign in to manage your Scholarivo profile and academic portfolio."
      footer={<div className="space-y-4 text-center text-sm"><p className="text-slate-600">New to Scholarivo? <Link to="/auth/signup" className="font-semibold text-primary hover:underline">Create an account</Link></p><Link to="/" className="inline-block text-xs text-slate-500 transition-colors hover:text-slate-900">← Back to public website</Link></div>}
    >
      <div className="scholarivo-auth-academic-summary mb-5 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3">
        <p className="text-sm font-semibold text-slate-800">Manage, consolidate, and showcase your academic impact.</p>
        <p className="mt-1.5 text-xs leading-5 text-slate-600">Bring together your publications, research metrics, projects and academic achievements from Google Scholar, Scopus, ORCID and other sources in one professional profile.</p>
        <div className="mt-3 flex flex-wrap gap-1.5">{academicCapabilities.map(capability => <span key={capability} className="rounded-md border border-blue-100 bg-white px-2 py-1 text-[10px] font-semibold text-[#2563A8]">{capability}</span>)}</div>
      </div>
      <form onSubmit={handleLogin} className="scholarivo-auth-form space-y-4" noValidate>
            {error && <ScholarivoAuthNotice tone="error">{error}</ScholarivoAuthNotice>}
            <div className="space-y-2.5">
              <Label htmlFor="scholarivo-signin-email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="scholarivo-signin-email"
                  type="email"
                  autoComplete="email"
                  className="h-11 pl-10"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setFieldErrors(current => ({ ...current, email: undefined })); }}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? "scholarivo-signin-email-error" : undefined}
                  required
                />
              </div>
              {fieldErrors.email && <p id="scholarivo-signin-email-error" role="alert" className="text-xs font-medium text-rose-700">{fieldErrors.email}</p>}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="scholarivo-signin-password">Password</Label>
                {mode === "supabase" && <Link to="/auth/forgot-password" className="text-xs font-semibold text-primary hover:underline">Forgot password?</Link>}
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="scholarivo-signin-password"
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  className="h-11 pl-10 pr-10"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setFieldErrors(current => ({ ...current, password: undefined })); }}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? "scholarivo-signin-password-error" : undefined}
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                  onClick={() => setShowPass(!showPass)}
                  aria-label={showPass ? "Hide password" : "Show password"}
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
              {fieldErrors.password && <p id="scholarivo-signin-password-error" role="alert" className="text-xs font-medium text-rose-700">{fieldErrors.password}</p>}
            </div>

            <Button type="submit" className="h-11 w-full font-semibold" disabled={submitting || isLoading || mode === "unavailable"}>{submitting ? "Signing in…" : "Sign In"}</Button>
          </form>

          {import.meta.env.DEV && mode === "local-development" && <div className="mt-5 space-y-3"><div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border"/><span>Local development</span><span className="h-px flex-1 bg-border"/></div><Button type="button" variant="outline" className="h-11 w-full" onClick={handleDemoLogin} disabled={submitting}>Continue as Demo Scholar</Button><p className="text-center text-xs leading-5 text-muted-foreground">Opens the existing Muhammad Ahmad local scholar workspace.</p></div>}

          <div className="mt-5"><ScholarivoAuthNotice>{configurationError || (mode === "local-development" ? "Local development mode is active. Production builds require Supabase authentication and database authorization." : "Authentication is secured by Supabase and access remains subject to scholar status and database policies.")}</ScholarivoAuthNotice></div>
    </ScholarivoAuthShell>
  );
}
