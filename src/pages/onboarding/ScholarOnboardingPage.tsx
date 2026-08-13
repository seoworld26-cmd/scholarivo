import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Check, ExternalLink, LoaderCircle, LogOut, Orbit, Trash2 } from "lucide-react";
import { ScholarivoLogo } from "@/components/ScholarivoLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuthentication } from "@/context/CurrentUserContext";
import { EXTERNAL_RESEARCH_IDENTITY_URLS, validateGoogleScholarProfileUrl, validateOptionalScopus, type OrcidReviewProfile } from "@/lib/onboarding";
import { beginOrcidConnection, completeOnboarding, confirmOrcidReview, disconnectPendingOrcid, loadOnboardingReview, saveOptionalResearchProfiles, syncOrcidPublications } from "@/lib/supabaseOnboardingRepository";
import "./scholarOnboarding.css";

type Feedback = { tone: "success" | "error" | "info"; message: string };

const emptyReview = (orcidId = "", connectedAt = ""): OrcidReviewProfile => ({
  orcidId, connectedAt, fullName: "", affiliation: "", affiliationChoices: [], country: "", researchAreas: [], works: [], confirmedAt: null,
});

export function ScholarOnboardingPage() {
  const authentication = useAuthentication();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [step, setStep] = useState<1 | 2 | 3>(authentication.scholar?.onboardingStep === 3 ? 3 : authentication.scholar?.orcidId ? 2 : 1);
  const [review, setReview] = useState<OrcidReviewProfile | null>(null);
  const [areas, setAreas] = useState("");
  const [googleScholar, setGoogleScholar] = useState(authentication.scholar?.googleScholarProfileUrl || "");
  const [googleScholarError, setGoogleScholarError] = useState("");
  const [scopus, setScopus] = useState("");
  const [feedback, setFeedback] = useState<Feedback>();
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);

  const onboardingCompleted = authentication.scholar?.onboardingStatus === "completed";
  const labels = ["Connect ORCID", "Review profile", "Finish setup"];
  const connected = Boolean(review?.orcidId || authentication.scholar?.orcidId);
  const feedbackClass = feedback?.tone === "error" ? "bg-rose-50 text-rose-800" : feedback?.tone === "success" ? "bg-teal-50 text-teal-900" : "bg-blue-50 text-blue-900";
  const areaList = useMemo(() => areas.split(",").map(value => value.trim()).filter(Boolean).slice(0, 20), [areas]);

  useEffect(() => {
    if (!authentication.isAuthenticated || authentication.mode !== "supabase") return;
    let active = true;
    setBusy(true);
    void loadOnboardingReview().then(data => {
      if (!active || !data) return;
      setReview(data);
      setAreas(data.researchAreas.join(", "));
      setStep(data.confirmedAt ? 3 : 2);
    }).catch(error => active && setFeedback({ tone: "error", message: error instanceof Error ? error.message : "Your review could not be restored." })).finally(() => active && setBusy(false));
    return () => { active = false; };
  }, [authentication.isAuthenticated, authentication.mode]);

  useEffect(() => {
    const result = params.get("orcid");
    if (!result) return;
    const messages: Record<string, Feedback> = {
      connected: { tone: "success", message: "ORCID connected. Review the public information below before continuing." },
      denied: { tone: "info", message: "ORCID authorization was cancelled. Nothing was changed." },
      expired: { tone: "error", message: "This ORCID connection expired. Please connect again." },
      error: { tone: "error", message: "ORCID could not be connected. Please try again." },
      duplicate: { tone: "error", message: "This ORCID iD is already connected to another Scholarivo account. Please sign in to that account or contact Scholarivo support." },
    };
    setFeedback(messages[result] || messages.error);
    setParams({}, { replace: true });
  }, [params, setParams]);

  if (authentication.isLoading) return <main className="flex min-h-[100dvh] items-center justify-center" role="status">Restoring your secure Scholarivo session…</main>;
  if (!authentication.isAuthenticated || !authentication.scholarId) return <Navigate to="/auth/signin?returnTo=%2Fonboarding" replace />;
  if (onboardingCompleted && !complete) return <Navigate to="/admin" replace />;

  const connect = async () => {
    setBusy(true); setFeedback(undefined);
    try { window.location.assign(await beginOrcidConnection()); }
    catch (error) { setFeedback({ tone: "error", message: error instanceof Error ? error.message : "ORCID is temporarily unavailable." }); setBusy(false); }
  };
  const confirmReview = async () => {
    if (!review?.fullName.trim()) return setFeedback({ tone: "error", message: "Enter your full name before continuing." });
    setBusy(true);
    try {
      const value = { ...review, fullName: review.fullName.trim(), affiliation: review.affiliation.trim(), country: review.country.trim(), researchAreas: areaList };
      await confirmOrcidReview(value); setReview({ ...value, confirmedAt: new Date().toISOString() }); setStep(3); setFeedback({ tone: "success", message: "Your ORCID profile review is confirmed." });
    } catch (error) { setFeedback({ tone: "error", message: error instanceof Error ? error.message : "Your review could not be saved." }); }
    finally { setBusy(false); }
  };
  const finish = async () => {
    const gs = validateGoogleScholarProfileUrl(googleScholar);
    const scopusResult = validateOptionalScopus(scopus);
    if (!gs.valid) {
      setGoogleScholarError("Add a valid Google Scholar profile URL to continue.");
      return;
    }
    setGoogleScholarError("");
    if (!scopusResult.valid) return setFeedback({ tone: "error", message: scopusResult.message });
    setBusy(true);
    try {
      await saveOptionalResearchProfiles({ googleScholar: gs.identity, scopus: scopusResult.normalizedValue });
      let syncWarning = false;
      try { await syncOrcidPublications(); } catch { syncWarning = true; }
      await completeOnboarding(); setComplete(true);
      setFeedback(syncWarning ? { tone: "info", message: "Your profile is ready. ORCID publications can be synchronized later from Publications." } : undefined);
      await authentication.refreshIdentity();
    } catch (error) { setFeedback({ tone: "error", message: error instanceof Error ? error.message : "Setup could not be completed." }); }
    finally { setBusy(false); }
  };
  const cancelConnection = async () => {
    if (review?.confirmedAt) return setFeedback({ tone: "info", message: "Confirmed profile data is protected. Update it later from Profile and Bio." });
    setBusy(true);
    try { await disconnectPendingOrcid(); setReview(null); setAreas(""); setStep(1); setFeedback({ tone: "info", message: "The pending ORCID connection was cancelled. Your Scholarivo account remains active." }); }
    catch (error) { setFeedback({ tone: "error", message: error instanceof Error ? error.message : "The connection could not be cancelled." }); }
    finally { setBusy(false); }
  };

  return <main className="scholarivo-onboarding min-h-[100dvh] overflow-x-hidden bg-slate-50 text-slate-950">
    <header className="border-b border-blue-100 bg-white"><div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6"><ScholarivoLogo size="sm" showText showByline={false}/><Button variant="ghost" className="min-h-11 gap-2" onClick={() => void authentication.signOut()}><LogOut className="h-4 w-4"/>Sign out</Button></div></header>
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <section className="text-center"><p className="text-xs font-bold uppercase tracking-[.18em] text-primary">Guided scholar setup</p><h1 className="mt-3 font-serif text-3xl font-bold sm:text-4xl">Welcome to Scholarivo</h1><p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-600">Connect your academic identity, review the public information you want to use, and finish your basic profile.</p></section>
      <ol className="mx-auto mt-7 grid max-w-2xl grid-cols-3 gap-2" aria-label="Onboarding progress">{labels.map((label, index) => <li key={label} aria-current={step === index + 1 ? "step" : undefined} className={`rounded-xl border px-2 py-3 text-center text-xs font-semibold sm:text-sm ${step >= index + 1 ? "border-blue-200 bg-blue-50 text-primary" : "border-slate-200 bg-white text-slate-500"}`}><span className="block">{index + 1}</span>{label}</li>)}</ol>
      {feedback && <p role={feedback.tone === "error" ? "alert" : "status"} aria-live="polite" className={`mx-auto mt-5 max-w-2xl rounded-xl px-4 py-3 text-sm ${feedbackClass}`}>{feedback.message}</p>}
      {busy && <p role="status" className="mt-5 flex items-center justify-center gap-2 text-sm text-slate-600"><LoaderCircle className="h-4 w-4 animate-spin"/>Working securely…</p>}

      {complete ? <section className="scholarivo-onboarding-card mx-auto mt-7 max-w-2xl rounded-3xl border border-blue-100 bg-white p-6 text-center shadow-sm sm:p-10"><Check className="mx-auto h-12 w-12 rounded-full bg-teal-50 p-2 text-teal-700"/><h2 className="mt-5 font-serif text-2xl font-bold">Your basic Scholarivo profile is ready.</h2><p className="mt-3 text-sm leading-6 text-slate-600">You can later update your affiliation, biography, profile photograph, research interests, publications, citation information, and research identity links.</p><div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row"><Button className="min-h-11" onClick={() => navigate("/admin/profile", { replace: true })}>Complete Profile and Bio</Button><Button variant="outline" className="min-h-11" onClick={() => navigate("/admin/publications", { replace: true })}>Add or Import Publications</Button></div></section> : step === 1 ?
      <section className="scholarivo-onboarding-card mx-auto mt-7 max-w-2xl rounded-3xl border border-blue-100 bg-white p-6 shadow-sm sm:p-9"><Orbit className="h-10 w-10 text-primary"/><h2 className="mt-4 font-serif text-2xl font-bold">Connect academic identity</h2><p className="mt-3 text-sm leading-6 text-slate-600">ORCID is required to verify your academic identity. You will return to Scholarivo after connecting. Scholarivo imports only information publicly available on your ORCID record.</p><Button className="mt-6 min-h-11 w-full sm:w-auto" disabled={busy} onClick={() => void connect()}>Connect ORCID</Button><div className="mt-6 border-t pt-5"><a href={EXTERNAL_RESEARCH_IDENTITY_URLS.orcidRegistration} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline">Create an ORCID iD <ExternalLink className="h-4 w-4"/></a><p className="text-sm text-slate-600">Create the account in the new tab, then return here and select “Connect ORCID”.</p></div></section> : step === 2 ?
      <section className="scholarivo-onboarding-card mx-auto mt-7 max-w-2xl space-y-5 rounded-3xl border border-blue-100 bg-white p-6 shadow-sm sm:p-9"><div><h2 className="font-serif text-2xl font-bold">Review imported profile</h2><p className="mt-2 text-sm text-slate-600">Review and correct the public ORCID information before it becomes your Scholarivo foundation.</p></div>{!connected ? <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">No verified ORCID connection was found. Reconnect to continue.</p> : <>
        <div><Label htmlFor="review-name">Full name</Label><Input id="review-name" className="mt-2 min-h-11" value={review?.fullName || ""} onChange={event => setReview(current => ({ ...(current || emptyReview(authentication.scholar?.orcidId, authentication.scholar?.orcidConnectedAt || "")), fullName: event.target.value }))}/></div>
        <div><Label htmlFor="review-affiliation">Current or most recent affiliation</Label><Input id="review-affiliation" className="mt-2 min-h-11" value={review?.affiliation || ""} placeholder="Affiliation not identified" onChange={event => setReview(current => current ? ({ ...current, affiliation: event.target.value }) : current)}/>{review?.affiliationChoices && review.affiliationChoices.length > 1 && <div className="mt-2 flex flex-wrap gap-2">{review.affiliationChoices.map(choice => <button type="button" key={choice} className="min-h-11 rounded-lg border px-3 text-sm" onClick={() => setReview(current => current ? ({ ...current, affiliation: choice }) : current)}>{choice}</button>)}</div>}</div>
        <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="review-country">Country (when available)</Label><Input id="review-country" className="mt-2 min-h-11" value={review?.country || ""} placeholder="Country not identified" onChange={event => setReview(current => current ? ({ ...current, country: event.target.value }) : current)}/></div><div><Label htmlFor="review-orcid">ORCID iD</Label><Input id="review-orcid" className="mt-2 min-h-11" readOnly value={review?.orcidId || authentication.scholar?.orcidId || ""}/><p className="mt-1 text-xs font-medium text-teal-700">ORCID connection status: Connected</p></div></div>
        <div><Label htmlFor="review-areas">Research keywords or areas</Label><Input id="review-areas" className="mt-2 min-h-11" value={areas} placeholder="Research areas not identified" onChange={event => setAreas(event.target.value)}/><p className="mt-1 text-xs text-slate-500">Separate areas with commas.</p></div>
        <div><h3 className="font-semibold">Public ORCID works</h3>{review?.importSummary && <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Found", review.importSummary.worksFound], ["Matched", review.importSummary.worksMatched], ["Ready", review.importSummary.worksReady], ["Review", review.importSummary.worksRequiringReview]].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 p-3 text-center"><dt className="text-xs text-slate-500">{label}</dt><dd className="text-lg font-bold text-slate-900">{value}</dd></div>)}</dl>}<p className="mt-3 text-xs text-slate-500">Up to two recent works are shown below. All approved public works will be considered during import.</p>{review?.works.length ? <ul className="mt-2 space-y-2">{review.works.slice(0, 2).map(work => <li key={work.id} className="flex items-start gap-3 rounded-xl border p-3"><span className="min-w-0 flex-1 text-sm"><strong className="block">{work.title}</strong><span className="text-slate-500">{[work.source, work.year, work.doi].filter(Boolean).join(" · ")}</span></span><button type="button" aria-label={`Remove ${work.title} from preview`} className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-rose-700" onClick={() => setReview(current => current ? ({ ...current, works: current.works.filter(item => item.id !== work.id) }) : current)}><Trash2 className="h-4 w-4"/></button></li>)}</ul> : <p className="mt-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">No public publications were found. You can still complete onboarding.</p>}</div>
      </>}<div className="flex flex-col gap-2 border-t pt-5 sm:flex-row"><Button className="min-h-11" disabled={busy || !connected} onClick={() => void confirmReview()}>Confirm and continue <ArrowRight className="ml-2 h-4 w-4"/></Button><Button variant="outline" className="min-h-11" disabled={busy} onClick={() => void connect()}>Reconnect ORCID</Button><Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => void cancelConnection()}>Cancel connection</Button></div></section> :
      <section className="scholarivo-onboarding-card mx-auto mt-7 max-w-2xl space-y-6 rounded-3xl border border-blue-100 bg-white p-6 shadow-sm sm:p-9">
        <div><h2 className="font-serif text-2xl font-bold">Research profiles</h2><p className="mt-2 text-sm text-slate-600">Google Scholar is required for new Scholarivo profiles. Scopus remains optional. These links do not sync citation counts during onboarding.</p></div>
        <div>
          <Label htmlFor="finish-gs">Google Scholar Profile URL <span className="text-red-600" aria-hidden="true">*</span><span className="sr-only"> (required)</span></Label>
          <Input id="finish-gs" type="url" required aria-required="true" aria-invalid={Boolean(googleScholarError)} aria-describedby="finish-gs-help finish-gs-error" className="mt-2 min-h-11" value={googleScholar} onChange={event => { setGoogleScholar(event.target.value); if (googleScholarError) setGoogleScholarError(""); }} placeholder="https://scholar.google.com/citations?user=…"/>
          <p id="finish-gs-help" className="mt-1 text-xs text-slate-500">Add your public Google Scholar profile so Scholarivo can support citation synchronization.</p>
          {googleScholarError && <p id="finish-gs-error" role="alert" className="mt-1 text-sm font-medium text-red-700">{googleScholarError}</p>}
          <a className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline" href={EXTERNAL_RESEARCH_IDENTITY_URLS.googleScholarProfiles} target="_blank" rel="noopener noreferrer">Open Google Scholar <ExternalLink className="h-4 w-4"/></a>
          <ol className="list-decimal pl-5 text-sm leading-6 text-slate-600"><li>Open your Google Scholar profile.</li><li>Copy the profile-page address.</li><li>Return to Scholarivo and paste it here.</li></ol>
        </div>
        <div><Label htmlFor="finish-scopus">Scopus Author ID or author-profile URL (Optional)</Label><Input id="finish-scopus" className="mt-2 min-h-11" value={scopus} onChange={event => setScopus(event.target.value)} placeholder="Author ID or https://www.scopus.com/authid/detail.uri?authorId=…"/><p className="mt-1 text-xs text-slate-500">Format is checked only; Scholarivo does not call Scopus APIs during onboarding.</p></div>
        <Button className="min-h-11 w-full sm:w-auto" disabled={busy} onClick={() => void finish()}>Complete setup</Button>
      </section>}
    </div>
  </main>;
}
