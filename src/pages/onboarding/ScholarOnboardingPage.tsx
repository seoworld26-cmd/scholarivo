import { useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpenCheck, Check, ChevronDown, Clock3, ExternalLink, Info, LogOut, Orbit, UserRoundCheck } from "lucide-react";
import { ScholarivoLogo } from "@/components/ScholarivoLogo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuthentication } from "@/context/CurrentUserContext";
import {
  EXTERNAL_RESEARCH_IDENTITY_URLS,
  isOnboardingExemptRole,
  shortenExternalProfileUrl,
  validateGoogleScholarProfileUrl,
} from "@/lib/onboarding";
import { saveOnboardingIdentity } from "@/lib/supabaseOnboardingRepository";
import "./scholarOnboarding.css";

type Feedback = { tone: "success" | "error" | "info"; message: string };

export function ScholarOnboardingPage() {
  const authentication = useAuthentication();
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [orcidDialogOpen, setOrcidDialogOpen] = useState(false);
  const [scholarHelpOpen, setScholarHelpOpen] = useState(false);
  const [googleScholarUrl, setGoogleScholarUrl] = useState(authentication.scholar?.googleScholarProfileUrl || "");
  const [savedGoogleScholarUrl, setSavedGoogleScholarUrl] = useState(authentication.scholar?.googleScholarProfileUrl || "");
  const [feedback, setFeedback] = useState<Feedback>();
  const [saving, setSaving] = useState(false);

  const completedAndNotExempt = authentication.scholar?.onboardingStatus === "completed"
    && !isOnboardingExemptRole(authentication.accountRole);
  const progressLabel = step === 1 ? "Research identity" : "Profile review";
  const savedLabel = useMemo(() => shortenExternalProfileUrl(savedGoogleScholarUrl), [savedGoogleScholarUrl]);

  if (authentication.isLoading) {
    return <main className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-6 text-sm text-slate-600" role="status">Restoring your secure Scholarivo session…</main>;
  }
  if (!authentication.isAuthenticated || !authentication.scholarId) {
    return <Navigate to="/auth/signin?returnTo=%2Fonboarding" replace />;
  }
  if (completedAndNotExempt) return <Navigate to="/admin" replace />;

  const persistGoogleScholar = async (skip: boolean) => {
    if (saving) return;
    setFeedback(undefined);
    const validation = skip ? null : validateGoogleScholarProfileUrl(googleScholarUrl);
    if (validation && !validation.valid) {
      setFeedback({ tone: "error", message: validation.message });
      return;
    }
    setSaving(true);
    try {
      const identity = validation?.valid ? validation.identity : null;
      if (authentication.mode === "supabase") {
        await saveOnboardingIdentity({ googleScholar: identity, skipGoogleScholar: skip });
        await authentication.refreshIdentity();
      }
      setSavedGoogleScholarUrl(identity?.normalizedUrl || "");
      setGoogleScholarUrl(identity?.normalizedUrl || "");
      setFeedback({
        tone: "success",
        message: skip
          ? "Google Scholar skipped for now. You can add it later."
          : "Google Scholar profile added.",
      });
    } catch (error) {
      setFeedback({ tone: "error", message: error instanceof Error ? error.message : "Your progress could not be saved." });
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await authentication.signOut();
    navigate("/", { replace: true });
  };

  return (
    <main className="scholarivo-onboarding min-h-[100dvh] overflow-x-hidden bg-slate-50 text-slate-950">
      <header className="border-b border-blue-100 bg-white/95">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <ScholarivoLogo size="sm" showText showByline={false} />
          <Button type="button" variant="ghost" className="min-h-11 gap-2 text-slate-600" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </Button>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <section aria-labelledby="onboarding-title" className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Guided scholar setup</p>
          <h1 id="onboarding-title" className="mt-3 font-serif text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Welcome to Scholarivo</h1>
          <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-7 text-slate-600 sm:text-base">
            Let us prepare the foundation of your academic profile. Connect your research identity and review your information before entering your workspace.
          </p>
          <div className="mx-auto mt-6 flex max-w-xl flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-2xl border border-blue-100 bg-white px-5 py-3 text-sm shadow-sm">
            <span className="font-semibold text-primary">Step {step} of 3</span>
            <span className="text-slate-700">{progressLabel}</span>
            <span className="flex items-center gap-1.5 text-slate-500"><Clock3 className="h-4 w-4" aria-hidden="true" />Estimated time: Under 2 minutes</span>
          </div>
        </section>

        {step === 1 ? (
          <section aria-label="Research identity setup" className="mt-8 grid gap-5 lg:grid-cols-2">
            <article className="scholarivo-onboarding-card flex min-w-0 flex-col rounded-3xl border border-blue-100 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-primary"><Orbit className="h-6 w-6" aria-hidden="true" /></div>
                <div className="min-w-0">
                  <h2 className="font-serif text-xl font-bold text-slate-950">Connect ORCID</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-600">Connect your ORCID account so Scholarivo can prepare the foundation of your academic profile.</p>
                </div>
              </div>
              <div className="mt-6">
                <Button type="button" className="min-h-11 w-full font-semibold sm:w-auto" onClick={() => setOrcidDialogOpen(true)}>Connect ORCID</Button>
              </div>
              <div className="mt-6 border-t border-slate-100 pt-5">
                <p className="text-sm font-medium text-slate-700">Don’t have an ORCID iD?</p>
                <a
                  href={EXTERNAL_RESEARCH_IDENTITY_URLS.orcidRegistration}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-bold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  aria-label="Create an ORCID iD on the official ORCID registration page (opens in a new tab)"
                >
                  Create an ORCID iD <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
                <p className="mt-2 text-sm leading-6 text-slate-600">Create your free ORCID iD, then return to Scholarivo and select Connect ORCID.</p>
                <p className="mt-4 flex items-start gap-2 rounded-xl bg-blue-50/80 p-3 text-xs leading-5 text-blue-950"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />ORCID provides researchers with a persistent digital identifier that distinguishes them from other authors.</p>
              </div>
            </article>

            <article className="scholarivo-onboarding-card flex min-w-0 flex-col rounded-3xl border border-blue-100 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-700"><BookOpenCheck className="h-6 w-6" aria-hidden="true" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h2 className="font-serif text-xl font-bold text-slate-950">Add Google Scholar Profile</h2><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-600">Optional</span></div>
                  <p className="mt-2 text-sm leading-6 text-slate-600">Add your public Google Scholar profile to help Scholarivo identify your publications and citation record.</p>
                </div>
              </div>
              <a href={EXTERNAL_RESEARCH_IDENTITY_URLS.googleScholarProfiles} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:w-fit" aria-label="Open Google Scholar profiles in a new tab">Open Google Scholar <ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
              <button type="button" className="mt-4 flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 text-left text-sm font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-expanded={scholarHelpOpen} onClick={() => setScholarHelpOpen(open => !open)}>How to copy your Google Scholar profile link <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${scholarHelpOpen ? "rotate-180" : ""}`} aria-hidden="true" /></button>
              {scholarHelpOpen && <ol className="mt-3 list-decimal space-y-1.5 pl-6 text-sm leading-6 text-slate-600"><li>Sign in to Google Scholar.</li><li>Open My profile.</li><li>Open your scholar profile page.</li><li>Copy the complete address from the browser address bar.</li><li>Return to Scholarivo and paste it below.</li></ol>}
              <div className="mt-5 space-y-2">
                <Label htmlFor="google-scholar-profile">Google Scholar profile link</Label>
                <Input id="google-scholar-profile" type="url" inputMode="url" value={googleScholarUrl} onChange={event => { setGoogleScholarUrl(event.target.value); setFeedback(undefined); }} placeholder="Paste your public Google Scholar profile URL" aria-invalid={feedback?.tone === "error"} aria-describedby="google-scholar-feedback" className="min-h-11" />
              </div>
              {feedback && <p id="google-scholar-feedback" role={feedback.tone === "error" ? "alert" : "status"} aria-live="polite" className={`mt-3 rounded-xl px-3 py-2.5 text-sm ${feedback.tone === "error" ? "bg-rose-50 text-rose-800" : feedback.tone === "success" ? "bg-teal-50 text-teal-900" : "bg-blue-50 text-blue-900"}`}>{feedback.message}</p>}
              {savedGoogleScholarUrl && <div className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-teal-100 bg-teal-50/60 p-3 text-sm text-teal-900"><Check className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1 truncate">{savedLabel}</span><button type="button" className="shrink-0 font-semibold underline underline-offset-4" onClick={() => setSavedGoogleScholarUrl("")}>Edit</button></div>}
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <Button type="button" className="min-h-11" disabled={saving} onClick={() => void persistGoogleScholar(false)}>{saving ? "Saving…" : "Save profile link"}</Button>
                <Button type="button" variant="ghost" className="min-h-11" disabled={saving} onClick={() => void persistGoogleScholar(true)}>Skip Google Scholar for now</Button>
              </div>
            </article>

            <div className="lg:col-span-2">
              <p className="text-center text-sm text-slate-500">You can connect or add your Scopus Author ID later from Research Identity settings.</p>
              <div className="mt-6 flex justify-end"><Button type="button" className="min-h-11 w-full gap-2 sm:w-auto" onClick={() => { setStep(2); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Continue <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button></div>
            </div>
          </section>
        ) : (
          <section aria-labelledby="review-title" className="mx-auto mt-8 max-w-2xl rounded-3xl border border-blue-100 bg-white p-6 text-center shadow-sm sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-primary"><UserRoundCheck className="h-7 w-7" aria-hidden="true" /></div>
            <h2 id="review-title" className="mt-5 font-serif text-2xl font-bold text-slate-950">Profile review is prepared for Sprint 9B</h2>
            <p className="mt-3 text-sm leading-7 text-slate-600">Your ORCID information will appear here for review after the secure ORCID connection is added.</p>
            <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">This step does not complete onboarding or unlock your Scholarivo workspace.</p>
            <Button type="button" variant="outline" className="mt-6 min-h-11 w-full gap-2 sm:w-auto" onClick={() => setStep(1)}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to research identity</Button>
          </section>
        )}
      </div>

      <Dialog open={orcidDialogOpen} onOpenChange={setOrcidDialogOpen}>
        <DialogContent aria-describedby="orcid-placeholder-description">
          <DialogHeader><DialogTitle>Connect ORCID</DialogTitle><DialogDescription id="orcid-placeholder-description">ORCID connection will be activated in the next integration step. No information has been saved.</DialogDescription></DialogHeader>
          <DialogFooter><Button type="button" onClick={() => setOrcidDialogOpen(false)}>Understood</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
