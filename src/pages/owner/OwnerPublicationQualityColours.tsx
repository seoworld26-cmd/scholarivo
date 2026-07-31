import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { PublicationQualityBar } from "@/components/publications/PublicationQualityBar";
import { QuartileBadge } from "@/components/publications/QuartileBadge";
import { PublicationDataIntegrityPanel } from "@/components/publications/PublicationDataIntegrityPanel";
import { useCurrentUser } from "@/context/CurrentUserContext";
import {
  SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS, getContrastRating, isHexColour,
  readPublicationQualityColours, resetPublicationQualityColours, savePublicationQualityColours,
  type PublicationQualityColours, type QuartileColourKey,
} from "@/lib/publicationQualityColours";
import {
  readPublicationQualityResolutionSettings, savePublicationQualityResolutionSettings,
  type PublicationQualityResolutionSettings,
} from "@/lib/publicationQualitySettings";

const KEYS: QuartileColourKey[] = ["q1", "q2", "q3", "q4", "other"];
const LABELS: Record<QuartileColourKey, string> = { q1: "Q1", q2: "Q2", q3: "Q3", q4: "Q4", other: "Other" };
const PREVIEW_SUMMARY = { totalPublications: 20, q1Count: 4, q2Count: 4, q3Count: 4, q4Count: 3, scopusIndexedCount: 16, sjrRankedCount: 15, scopusUnrankedCount: 1, noSjrQuartileCount: 5 };

function ColourInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="space-y-1 text-xs font-medium text-slate-600"><span>{label}</span><div className="flex gap-2"><input type="color" value={isHexColour(value) ? value : "#000000"} onChange={event => onChange(event.target.value.toUpperCase())} className="h-9 w-11 cursor-pointer rounded border bg-white p-1" /><Input value={value} onChange={event => onChange(event.target.value.toUpperCase())} className="h-9 font-mono uppercase" maxLength={7} /></div></label>;
}

export function OwnerPlatformSettings() {
  const cards = [
    ["Publication Quality Resolution", "Choose historical/current SJR policy and evidence safeguards.", "/owner/settings/publication-quality-resolution"],
    ["Publication Quality Colours", "Configure the global Q1–Q4 and Other palette.", "/owner/settings/publication-quality-colours"],
    ["Diagnostics", "Inspect source, edition, conflict and rendered-card integrity.", "/owner/settings/diagnostics"],
  ];
  return <PageContainer><PageHeader title="Platform Settings" subtitle="Global owner-controlled settings shared by public and scholar interfaces." /><div className="grid gap-3 md:grid-cols-3">{cards.map(([title, description, href]) => <SectionCard key={title}><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{description}</p><Button asChild className="mt-4"><Link to={href}>Open <ArrowRight className="ml-2 h-4 w-4" /></Link></Button></SectionCard>)}</div></PageContainer>;
}

export function OwnerPublicationQualityResolution() {
  const owner = useCurrentUser();
  const [draft, setDraft] = useState<PublicationQualityResolutionSettings>(readPublicationQualityResolutionSettings);
  const save = () => { setDraft(savePublicationQualityResolutionSettings(draft, owner.name)); toast.success("Publication quality resolution policy saved."); };
  const toggles: Array<[keyof PublicationQualityResolutionSettings, string]> = [
    ["showCurrentQuartileInTooltip", "Show current quartile in tooltip"], ["showSjrEditionInTooltip", "Show SJR edition in tooltip"],
    ["warnOnLegacyCanonicalConflicts", "Warn on legacy/canonical conflicts"], ["blockUnsupportedManualQuartiles", "Block unsupported manual quartiles"],
    ["includeDraftInPrivateMetricsOnly", "Include Draft records in private metrics only"],
  ];
  return <PageContainer><PageHeader title="Publication Quality Resolution" subtitle="Owner-only policy for historical and current journal classifications." /><SectionCard><label className="text-sm font-medium">Primary publication-card quartile<select className="mt-2 block w-full max-w-xl rounded-md border bg-white px-3 py-2" value={draft.primaryQuartile} onChange={event => setDraft(current => ({ ...current, primaryQuartile: event.target.value as PublicationQualityResolutionSettings["primaryQuartile"] }))}><option value="publication_year">Publication-year SJR</option><option value="current">Current SJR</option><option value="publication_year_with_current_fallback">Publication-year with clearly labelled current fallback</option></select></label><div className="mt-5 grid gap-3">{toggles.map(([key, label]) => <label key={key} className="flex items-center gap-3 text-sm"><input type="checkbox" checked={Boolean(draft[key])} onChange={event => setDraft(current => ({ ...current, [key]: event.target.checked }))}/>{label}</label>)}</div><Button className="mt-5" onClick={save}><Save className="mr-2 h-4 w-4"/>Save Resolution Policy</Button></SectionCard></PageContainer>;
}

export function OwnerPublicationDiagnostics() {
  return <PageContainer><PageHeader title="Diagnostics" subtitle="Owner-only publication quality and public-rendering audits." /><PublicationDataIntegrityPanel /></PageContainer>;
}

export function OwnerPublicationQualityColours() {
  const owner = useCurrentUser();
  const [draft, setDraft] = useState<PublicationQualityColours>(readPublicationQualityColours);
  const invalid = KEYS.some(key => !isHexColour(draft[key].background) || !isHexColour(draft[key].text));
  const contrast = useMemo(() => Object.fromEntries(KEYS.map(key => [key, getContrastRating(draft[key].background, draft[key].text)])) as Record<QuartileColourKey, ReturnType<typeof getContrastRating>>, [draft]);
  const lowContrast = KEYS.filter(key => contrast[key].ratio < 4.5);

  const setColour = (key: QuartileColourKey, field: "background" | "text", value: string) => setDraft(current => ({ ...current, [key]: { ...current[key], [field]: value } }));
  const save = () => {
    if (invalid) return toast.error("Enter six-digit hexadecimal colours before saving.");
    if (lowContrast.length && !window.confirm(`${lowContrast.map(key => LABELS[key]).join(", ")} do not meet the recommended WCAG AA 4.5:1 contrast ratio. Save these colours anyway?`)) return;
    const saved = savePublicationQualityColours(draft, owner.name);
    setDraft(saved);
    toast.success("Publication quality colours saved globally.");
  };
  const reset = () => {
    if (!window.confirm("Reset global publication quality colours to the Scholarivo defaults?")) return;
    const saved = resetPublicationQualityColours(owner.name);
    setDraft(saved);
    toast.success("Scholarivo default colours restored.");
  };

  return <PageContainer><PageHeader title="Publication Quality Colours" subtitle="Global owner-only Q1–Q4 and Other colours for Scholarivo publication-quality interfaces." /><div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.8fr)]"><SectionCard><div className="grid gap-4 sm:grid-cols-2">{KEYS.map(key => <div key={key} className="rounded-lg border p-3"><div className="mb-3 flex items-center justify-between"><QuartileBadge quartile={LABELS[key]} /><span className={`text-xs font-semibold ${contrast[key].label === "Good" ? "text-emerald-700" : contrast[key].label === "Warning" ? "text-amber-700" : "text-red-700"}`}>{contrast[key].label} · {contrast[key].ratio.toFixed(2)}:1</span></div><div className="grid gap-3"><ColourInput label="Background colour" value={draft[key].background} onChange={value => setColour(key, "background", value)} /><ColourInput label="Text colour" value={draft[key].text} onChange={value => setColour(key, "text", value)} /></div></div>)}</div>{lowContrast.length > 0 && <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><strong>Contrast warning:</strong> {lowContrast.map(key => LABELS[key]).join(", ")} fall below the recommended 4.5:1 ratio. Prefer white or near-black text depending on the background.</div>}<div className="mt-4 flex flex-wrap gap-2"><Button onClick={save} disabled={invalid}><Save className="mr-2 h-4 w-4" />Save Colours</Button><Button variant="outline" onClick={reset}><RotateCcw className="mr-2 h-4 w-4" />Reset to Scholarivo Defaults</Button></div></SectionCard><SectionCard><h2 className="font-semibold">Live preview</h2><p className="mt-1 text-xs text-muted-foreground">Colours retain visible labels and are never the only quality indicator.</p><div className="mt-4 flex flex-wrap gap-2">{KEYS.slice(0, 4).map(key => <span key={key} style={{ ["--quartile-" + key + "-bg" as string]: draft[key].background, ["--quartile-" + key + "-text" as string]: draft[key].text } as React.CSSProperties}><QuartileBadge quartile={LABELS[key]} /></span>)}</div><div className="mt-5" style={Object.fromEntries(KEYS.flatMap(key => [[`--quartile-${key}-bg`, draft[key].background], [`--quartile-${key}-text`, draft[key].text]])) as React.CSSProperties}><PublicationQualityBar summary={PREVIEW_SUMMARY} preview /></div><p className="mt-4 text-xs text-muted-foreground">Accessible recommendation: target at least 4.5:1 text contrast. Saved low-contrast choices require explicit confirmation.</p>{draft.updatedAt && <p className="mt-3 text-xs text-muted-foreground">Last saved {new Date(draft.updatedAt).toLocaleString()} by {draft.updatedBy || "owner"}.</p>}</SectionCard></div></PageContainer>;
}

export { SCHOLARIVO_DEFAULT_PUBLICATION_QUALITY_COLOURS };
