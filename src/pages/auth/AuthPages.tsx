import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuthentication } from "@/context/CurrentUserContext";
import { completeScholarOnboarding } from "@/lib/supabaseOnboardingRepository";
import { ScholarivoAuthNotice, ScholarivoAuthShell } from "@/components/auth/ScholarivoAuthShell";

function AuthShell({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <ScholarivoAuthShell title={title} description={description} footer={<div className="text-center"><Link to="/auth/signin" className="text-sm font-semibold text-primary hover:underline">Back to sign in</Link></div>}>{children}</ScholarivoAuthShell>;
}

export function ScholarSignUp() {
  const { signUp, signInDemo, mode } = useAuthentication();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [status, setStatus] = useState<{ message: string; tone: "success" | "error" }>();
  const [submitting, setSubmitting] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    if (import.meta.env.DEV && mode === "local-development") {
      const result = await signInDemo();
      setSubmitting(false);
      if (result.ok) {
        navigate("/admin");
        return;
      }
      setStatus({ message: result.message || "Development signup is unavailable.", tone: "error" });
      return;
    }
    if (mode !== "supabase") {
      setSubmitting(false);
      setStatus({ message: "Account creation is unavailable until production authentication is configured.", tone: "error" });
      return;
    }
    const result = await signUp(form.email, form.password, form.name);
    setSubmitting(false);
    setStatus({
      message: result.ok
        ? result.verificationRequired
          ? "Check your email to verify your account before continuing."
          : "Account created. You may continue to onboarding."
        : result.message || "Your account could not be created.",
      tone: result.ok ? "success" : "error",
    });
  };
  return <AuthShell title="Create a Scholarivo account" description="Build a secure scholar workspace for your profile, publications, projects, and research impact.">
    <div className="mb-7"><ScholarivoAuthNotice>{mode === "local-development" ? "Development mode uses the existing local scholar workspace and continues directly to the dashboard." : "Your scholar profile remains private and unpublished until onboarding and account activation are completed."}</ScholarivoAuthNotice></div>
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-2.5"><Label htmlFor="scholarivo-signup-name">Full name</Label><Input id="scholarivo-signup-name" className="h-11" autoComplete="name" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} required maxLength={120}/></div>
      <div className="space-y-2.5"><Label htmlFor="scholarivo-signup-email">Email</Label><Input id="scholarivo-signup-email" className="h-11" type="email" autoComplete="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} required/></div>
      <div className="space-y-2.5"><Label htmlFor="scholarivo-signup-password">Password</Label><Input id="scholarivo-signup-password" className="h-11" type="password" autoComplete="new-password" minLength={10} value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} required/><p className="text-xs leading-5 text-slate-500">Use at least 10 characters.</p></div>
      {status && <ScholarivoAuthNotice tone={status.tone}>{status.message}</ScholarivoAuthNotice>}
      <Button className="h-11 w-full font-semibold" disabled={submitting || mode === "unavailable"}>{submitting ? "Creating account…" : "Create account"}</Button>
    </form>
  </AuthShell>;
}

export function ForgotPassword() {
  const { resetPassword, mode } = useAuthentication();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<string>();
  if (mode !== "supabase") return <Navigate to="/admin/login" replace/>;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await resetPassword(email);
    setStatus(result.ok ? "If the address can receive a reset email, instructions have been sent." : result.message);
  };
  return <AuthShell title="Reset your password" description="Request a secure password-reset link."><form onSubmit={submit} className="space-y-5"><div className="space-y-2.5"><Label htmlFor="scholarivo-reset-email">Email</Label><Input id="scholarivo-reset-email" className="h-11" type="email" value={email} onChange={event => setEmail(event.target.value)} required/></div>{status && <ScholarivoAuthNotice>{status}</ScholarivoAuthNotice>}<Button className="h-11 w-full">Send reset link</Button></form></AuthShell>;
}

export function UpdatePassword() {
  const { updatePassword, mode, isAuthenticated } = useAuthentication();
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<string>();
  if (mode !== "supabase") return <Navigate to="/admin/login" replace/>;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await updatePassword(password);
    setStatus(result.ok ? "Your password has been updated." : result.message);
  };
  return <AuthShell title="Choose a new password" description={isAuthenticated ? "Enter a new password for your Scholarivo account." : "Open the valid reset link from your email before setting a new password."}><form onSubmit={submit} className="space-y-5"><div className="space-y-2.5"><Label htmlFor="scholarivo-new-password">New password</Label><Input id="scholarivo-new-password" className="h-11" type="password" minLength={10} value={password} onChange={event => setPassword(event.target.value)} required disabled={!isAuthenticated}/></div>{status && <ScholarivoAuthNotice>{status}</ScholarivoAuthNotice>}<Button className="h-11 w-full" disabled={!isAuthenticated}>Update password</Button></form></AuthShell>;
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
  if (authentication.mode !== "supabase" || !authentication.isAuthenticated || !authentication.scholarId) return <Navigate to="/admin/login" replace/>;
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
