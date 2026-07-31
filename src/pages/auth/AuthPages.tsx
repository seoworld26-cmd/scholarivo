import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuthentication } from "@/context/CurrentUserContext";
import { completeScholarOnboarding } from "@/lib/supabaseOnboardingRepository";
import { ScholarivoAuthNotice, ScholarivoAuthShell } from "@/components/auth/ScholarivoAuthShell";
import { isSecurePassword, isValidEmail, MINIMUM_PASSWORD_LENGTH } from "@/lib/authentication";

function AuthShell({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <ScholarivoAuthShell title={title} description={description} footer={<div className="text-center"><Link to="/auth/signin" className="text-sm font-semibold text-primary hover:underline">Back to sign in</Link></div>}>{children}</ScholarivoAuthShell>;
}

export function ScholarSignUp() {
  const { signUp, signInDemo, mode, isAuthenticated, isLoading } = useAuthentication();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [status, setStatus] = useState<{ message: string; tone: "success" | "error" }>();
  const [submitting, setSubmitting] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setStatus(undefined);
    const nextErrors: { name?: string; email?: string; password?: string } = {};
    if (!form.name.trim()) nextErrors.name = "Enter your full name.";
    if (!isValidEmail(form.email)) nextErrors.email = "Enter a valid email address.";
    if (!isSecurePassword(form.password)) nextErrors.password = `Use at least ${MINIMUM_PASSWORD_LENGTH} characters.`;
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSubmitting(true);
    try {
      if (import.meta.env.DEV && mode === "local-development") {
        const result = await signInDemo();
        if (result.ok) {
          navigate("/admin", { replace: true });
          return;
        }
        setStatus({ message: result.message || "Development signup is unavailable.", tone: "error" });
        return;
      }
      if (mode !== "supabase") {
        setStatus({ message: "Account creation is unavailable until production authentication is configured.", tone: "error" });
        return;
      }
      const result = await signUp(form.email.trim(), form.password, form.name.trim());
      if (result.ok && !result.verificationRequired) {
        navigate("/admin", { replace: true });
        return;
      }
      setStatus({
        message: result.ok
          ? "Check your email to verify your account before signing in."
          : result.message || "Your account could not be created.",
        tone: result.ok ? "success" : "error",
      });
      if (result.ok) setForm(current => ({ ...current, password: "" }));
    } finally {
      setSubmitting(false);
    }
  };
  if (isLoading && !submitting) return <AuthShell title="Restoring your session" description="Scholarivo is securely checking your account."><p role="status" className="text-sm text-muted-foreground">Please wait…</p></AuthShell>;
  if (isAuthenticated) return <Navigate to="/admin" replace />;
  return <AuthShell title="Create a Scholarivo account" description="Build a secure scholar workspace for your profile, publications, projects, and research impact.">
    <div className="mb-7"><ScholarivoAuthNotice>{mode === "local-development" ? "Development mode uses the existing local scholar workspace and continues directly to the dashboard." : "Your scholar profile remains private and unpublished until onboarding and account activation are completed."}</ScholarivoAuthNotice></div>
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="space-y-2.5"><Label htmlFor="scholarivo-signup-name">Full name</Label><Input id="scholarivo-signup-name" className="h-11" autoComplete="name" value={form.name} onChange={event => { setForm({ ...form, name: event.target.value }); setFieldErrors(current => ({ ...current, name: undefined })); }} aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? "scholarivo-signup-name-error" : undefined} required maxLength={120}/>{fieldErrors.name && <p id="scholarivo-signup-name-error" role="alert" className="text-xs font-medium text-rose-700">{fieldErrors.name}</p>}</div>
      <div className="space-y-2.5"><Label htmlFor="scholarivo-signup-email">Email</Label><Input id="scholarivo-signup-email" className="h-11" type="email" autoComplete="email" value={form.email} onChange={event => { setForm({ ...form, email: event.target.value }); setFieldErrors(current => ({ ...current, email: undefined })); }} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "scholarivo-signup-email-error" : undefined} required/>{fieldErrors.email && <p id="scholarivo-signup-email-error" role="alert" className="text-xs font-medium text-rose-700">{fieldErrors.email}</p>}</div>
      <div className="space-y-2.5"><Label htmlFor="scholarivo-signup-password">Password</Label><Input id="scholarivo-signup-password" className="h-11" type="password" autoComplete="new-password" minLength={MINIMUM_PASSWORD_LENGTH} value={form.password} onChange={event => { setForm({ ...form, password: event.target.value }); setFieldErrors(current => ({ ...current, password: undefined })); }} aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? "scholarivo-signup-password-error" : "scholarivo-signup-password-hint"} required/><p id="scholarivo-signup-password-hint" className="text-xs leading-5 text-slate-500">Use at least {MINIMUM_PASSWORD_LENGTH} characters.</p>{fieldErrors.password && <p id="scholarivo-signup-password-error" role="alert" className="text-xs font-medium text-rose-700">{fieldErrors.password}</p>}</div>
      {status && <ScholarivoAuthNotice tone={status.tone}>{status.message}</ScholarivoAuthNotice>}
      <Button className="h-11 w-full font-semibold" disabled={submitting || mode === "unavailable"}>{submitting ? "Creating account…" : "Create account"}</Button>
    </form>
  </AuthShell>;
}

export function ForgotPassword() {
  const { resetPassword, mode } = useAuthentication();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string>();
  const [status, setStatus] = useState<{ message: string; tone: "success" | "error" }>();
  const [submitting, setSubmitting] = useState(false);
  if (mode !== "supabase") return <Navigate to="/admin/login" replace/>;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setStatus(undefined);
    if (!isValidEmail(email)) {
      setEmailError("Enter a valid email address.");
      return;
    }
    setEmailError(undefined);
    setSubmitting(true);
    try {
      const result = await resetPassword(email.trim());
      setStatus({
        message: result.ok ? "If the address can receive a reset email, instructions have been sent." : result.message || "The reset request could not be completed.",
        tone: result.ok ? "success" : "error",
      });
    } finally {
      setSubmitting(false);
    }
  };
  return <AuthShell title="Reset your password" description="Request a secure password-reset link."><form onSubmit={submit} className="space-y-5" noValidate><div className="space-y-2.5"><Label htmlFor="scholarivo-reset-email">Email</Label><Input id="scholarivo-reset-email" className="h-11" type="email" autoComplete="email" value={email} onChange={event => { setEmail(event.target.value); setEmailError(undefined); }} aria-invalid={Boolean(emailError)} aria-describedby={emailError ? "scholarivo-reset-email-error" : undefined} required/>{emailError && <p id="scholarivo-reset-email-error" role="alert" className="text-xs font-medium text-rose-700">{emailError}</p>}</div>{status && <ScholarivoAuthNotice tone={status.tone}>{status.message}</ScholarivoAuthNotice>}<Button className="h-11 w-full" disabled={submitting}>{submitting ? "Sending reset link…" : "Send reset link"}</Button></form></AuthShell>;
}

export function UpdatePassword() {
  const { updatePassword, mode, isAuthenticated, isLoading } = useAuthentication();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirmation?: string }>({});
  const [status, setStatus] = useState<{ message: string; tone: "success" | "error" }>();
  const [submitting, setSubmitting] = useState(false);
  if (mode !== "supabase") return <Navigate to="/admin/login" replace/>;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const nextErrors: { password?: string; confirmation?: string } = {};
    if (!isSecurePassword(password)) nextErrors.password = `Use at least ${MINIMUM_PASSWORD_LENGTH} characters.`;
    if (!confirmation) nextErrors.confirmation = "Confirm your new password.";
    else if (password !== confirmation) nextErrors.confirmation = "The passwords do not match.";
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSubmitting(true);
    setStatus(undefined);
    try {
      const result = await updatePassword(password);
      if (result.ok) {
        setPassword("");
        setConfirmation("");
        setStatus({ message: "Your password has been updated.", tone: "success" });
        navigate("/admin", { replace: true });
      } else {
        setStatus({ message: result.message || "Your password could not be updated.", tone: "error" });
      }
    } finally {
      setSubmitting(false);
    }
  };
  if (isLoading) return <AuthShell title="Checking your reset link" description="Scholarivo is securely restoring the password-recovery session."><p role="status" className="text-sm text-muted-foreground">Please wait…</p></AuthShell>;
  return <AuthShell title="Choose a new password" description={isAuthenticated ? "Enter and confirm a new password for your Scholarivo account." : "Open the valid reset link from your email before setting a new password."}><form onSubmit={submit} className="space-y-5" noValidate><div className="space-y-2.5"><Label htmlFor="scholarivo-new-password">New password</Label><Input id="scholarivo-new-password" className="h-11" type="password" autoComplete="new-password" minLength={MINIMUM_PASSWORD_LENGTH} value={password} onChange={event => { setPassword(event.target.value); setFieldErrors(current => ({ ...current, password: undefined })); }} aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? "scholarivo-new-password-error" : "scholarivo-new-password-hint"} required disabled={!isAuthenticated}/><p id="scholarivo-new-password-hint" className="text-xs leading-5 text-slate-500">Use at least {MINIMUM_PASSWORD_LENGTH} characters.</p>{fieldErrors.password && <p id="scholarivo-new-password-error" role="alert" className="text-xs font-medium text-rose-700">{fieldErrors.password}</p>}</div><div className="space-y-2.5"><Label htmlFor="scholarivo-confirm-password">Confirm new password</Label><Input id="scholarivo-confirm-password" className="h-11" type="password" autoComplete="new-password" value={confirmation} onChange={event => { setConfirmation(event.target.value); setFieldErrors(current => ({ ...current, confirmation: undefined })); }} aria-invalid={Boolean(fieldErrors.confirmation)} aria-describedby={fieldErrors.confirmation ? "scholarivo-confirm-password-error" : undefined} required disabled={!isAuthenticated}/>{fieldErrors.confirmation && <p id="scholarivo-confirm-password-error" role="alert" className="text-xs font-medium text-rose-700">{fieldErrors.confirmation}</p>}</div>{!isAuthenticated && <ScholarivoAuthNotice tone="error">This password-reset link is invalid or has expired. Request a new link and try again.</ScholarivoAuthNotice>}{status && <ScholarivoAuthNotice tone={status.tone}>{status.message}</ScholarivoAuthNotice>}<Button className="h-11 w-full" disabled={!isAuthenticated || submitting}>{submitting ? "Updating password…" : "Update password"}</Button></form></AuthShell>;
}

export function AuthCallback() {
  const { isLoading, isAuthenticated, configurationError } = useAuthentication();
  if (isLoading) return <AuthShell title="Verifying your account" description="Scholarivo is securely restoring your session."><p className="text-sm text-muted-foreground">Please wait…</p></AuthShell>;
  if (isAuthenticated) return <Navigate to="/admin" replace/>;
  return <AuthShell title="Verification could not be completed" description={configurationError || "The link may be expired or invalid."}><p className="text-sm text-muted-foreground">Request a new verification or password-reset email and try again.</p></AuthShell>;
}

export function ScholarOnboarding() {
  const authentication = useAuthentication();
  const [form, setForm] = useState({ displayName: authentication.user.name, publicSlug: "", affiliation: "", designation: "", researchField: "", interests: "", joinNetwork: false, publishProfile: false });
  const [status, setStatus] = useState<string>();
  if (authentication.isLoading) return <AuthShell title="Restoring your session" description="Scholarivo is securely checking your scholar account."><p role="status" className="text-sm text-muted-foreground">Please wait…</p></AuthShell>;
  if (authentication.mode !== "supabase" || !authentication.isAuthenticated || !authentication.scholarId) return <Navigate to="/auth/signin?returnTo=%2Fauth%2Fonboarding" replace/>;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const message = await completeScholarOnboarding({
        scholarId: authentication.scholarId!,
        displayName: form.displayName,
        publicSlug: form.publicSlug,
        affiliation: form.affiliation,
        designation: form.designation,
        researchField: form.researchField,
        interests: form.interests.split(",").map(value => value.trim()).filter(Boolean),
        joinNetwork: form.joinNetwork,
        publishProfile: form.publishProfile,
      });
      setStatus(message);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Onboarding could not be completed.");
    }
  };
  return <AuthShell title="Complete scholar onboarding" description="Set your stable scholar identity and choose whether to publish. Optional metrics can be added later."><form onSubmit={submit} className="space-y-4"><div><Label>Display name</Label><Input value={form.displayName} onChange={event => setForm({ ...form, displayName: event.target.value })} required/></div><div><Label>Public address</Label><Input value={form.publicSlug} placeholder="muhammad-ahmad" onChange={event => setForm({ ...form, publicSlug: event.target.value.toLowerCase() })} required/></div><div><Label>Affiliation</Label><Input value={form.affiliation} onChange={event => setForm({ ...form, affiliation: event.target.value })}/></div><div><Label>Designation</Label><Input value={form.designation} onChange={event => setForm({ ...form, designation: event.target.value })}/></div><div><Label>Primary research field</Label><Input value={form.researchField} onChange={event => setForm({ ...form, researchField: event.target.value })}/></div><div><Label>Research interests</Label><Input value={form.interests} placeholder="ESG, Finance, Working capital" onChange={event => setForm({ ...form, interests: event.target.value })}/></div><label className="flex gap-2 text-sm"><input type="checkbox" checked={form.joinNetwork} onChange={event => setForm({ ...form, joinNetwork: event.target.checked })}/>Prepare my profile for Scholar Network participation</label><label className="flex gap-2 text-sm"><input type="checkbox" checked={form.publishProfile} onChange={event => setForm({ ...form, publishProfile: event.target.checked })}/>Publish my public profile after activation</label>{status && <p role="status" className="rounded-lg bg-muted p-3 text-sm">{status}</p>}<Button className="w-full">Complete onboarding</Button></form></AuthShell>;
}
