import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/layout/PagePrimitives";
import { useScholarData } from "@/context/ScholarDataContext";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";
import {
  derivePublicPublicationQualitySummary, getPublicationCollectionDiagnostics,
  getAllAdminPublications, getPublishedPublications, getPublicPublicationExclusionReason, getPubliclyVisiblePublications,
} from "@/lib/publicPublicationSelectors";
import { resolvePublicationQualityBadges } from "@/lib/journalQualityResolver";

const domAudit = () => {
  try { return JSON.parse(sessionStorage.getItem("scholarivo_public_publication_dom_audit") || "null"); } catch { return undefined; }
};

const requestPublicDomAudit = () => sessionStorage.setItem("scholarivo_public_publication_audit_requested_at", new Date().toISOString());

const statusClass = (status: "Passed" | "Warning" | "Failed") => status === "Passed"
  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
  : status === "Warning" ? "border-amber-200 bg-amber-50 text-amber-700" : "border-red-200 bg-red-50 text-red-700";

export function PublicationDataIntegrityPanel() {
  const { publications, scholarProfile, activeAccountId, activeProfileId, publicationStorageNamespace, demonstrationFallbackUsed } = useScholarData();
  const [auditRunAt, setAuditRunAt] = useState<string>();
  useEffect(() => { requestPublicDomAudit(); }, []);
  const allAdmin = useMemo(() => getAllAdminPublications(publications), [publications]);
  const published = useMemo(() => getPublishedPublications(publications), [publications]);
  const publicPortfolio = useMemo(() => getPubliclyVisiblePublications(publications), [publications]);
  const resolved = usePublicationQuality(publications);
  const quality = useMemo(() => new Map(publications.map(publication => [publication.id, resolved.get(publication.id) || resolvePublicationQualityBadges(publication)])), [publications, resolved]);
  const summary = useMemo(() => derivePublicPublicationQualitySummary(publicPortfolio, quality), [publicPortfolio, quality]);
  const diagnostics = useMemo(() => getPublicationCollectionDiagnostics(publications, publicPortfolio, publicPortfolio, summary, quality), [publications, publicPortfolio, quality, summary]);
  const visibleIds = new Set(publicPortfolio.map(publication => publication.id));
  const mounted = auditRunAt ? domAudit() : undefined;
  const mountedIds = new Set<string>(mounted?.mountedIds || []);
  const cardQuartileCount = publicPortfolio.filter(publication => quality.get(publication.id)?.quartile).length;
  const barQuartileCount = summary.sjrRankedCount;
  const legacyConflicts = [...quality.values()].filter(item => item.legacyConflict).length;
  const currentFallbacks = [...quality.values()].filter(item => item.fallbackUsed).length;
  const historicalUnavailable = [...quality.values()].filter(item => item.historicalSjr.status === "edition_unavailable").length;
  const sourceUnverified = [...quality.values()].filter(item => item.quartile && (!item.displayedSjr.sourceEditionId || !item.canonicalJournalId)).length;
  const separationIssues = [...quality.values()].filter(item => item.historicalSjr.editionYear && item.currentSjr.editionYear && item.historicalSjr.editionYear !== item.currentSjr.editionYear && item.historicalSjr.sourceEditionId === item.currentSjr.sourceEditionId).length;
  const checks: Array<[string, "Passed" | "Warning" | "Failed"]> = [
    ["Public eligible = card input", publicPortfolio.length === diagnostics.renderedRecordsBeforeFilters ? "Passed" : "Failed"],
    ["Card/Bar Consistency", cardQuartileCount === barQuartileCount ? "Passed" : "Failed"],
    ["SJR editions resolved correctly", sourceUnverified === 0 ? "Passed" : "Warning"],
    ["Current/Historical Separation", separationIssues === 0 ? "Passed" : "Failed"],
    ["DOM card IDs", !mounted || mounted.filtersActive || mounted.activeProfileId !== activeProfileId ? "Warning" : mountedIds.size === publicPortfolio.length && publicPortfolio.every(item => mountedIds.has(String(item.id))) ? "Passed" : "Failed"],
  ];
  const publishedIds = new Set(published.map(item => String(item.id)));
  const eligibleIds = new Set(publicPortfolio.map(item => String(item.id)));
  const passedIds = new Set<string>(mounted?.passedToRendererIds || []);
  const missingFromMetrics = [...publishedIds].filter(id => !quality.get(publications.find(item => String(item.id) === id)?.id));
  const eligibleMissingFromRenderer = [...eligibleIds].filter(id => mounted && !passedIds.has(id));
  const eligibleMissingFromMounted = [...eligibleIds].filter(id => mounted && !mountedIds.has(id));
  const metricsSummary = derivePublicPublicationQualitySummary(published, quality);
  const quartileDifferences = Object.fromEntries((["Q1", "Q2", "Q3", "Q4"] as const).map(quartile => [quartile, published.filter(item => quality.get(item.id)?.quartile === quartile && !eligibleIds.has(String(item.id))).map(item => String(item.id))]));
  const metrics = [
    ["Admin records", allAdmin.length], ["Draft", allAdmin.filter(item => String(item.status || "").toLowerCase() === "draft").length], ["Hidden", allAdmin.filter(item => item.hidden === true || item.showOnHomepage === false || item.isHidden === true).length], ["Private", allAdmin.filter(item => item.isPublic === false || item.publicVisibility === false || (item.visibility && String(item.visibility).toLowerCase() !== "public")).length],
    ["Published / Metrics total", published.length], ["Public eligible / header", publicPortfolio.length], ["Passed to renderer", mounted?.passedToRendererIds?.length ?? "Open public page"],
    ["Mounted cards", mounted?.mountedIds?.length ?? "Run public page"], ["Q1", summary.q1Count], ["Q2", summary.q2Count], ["Q3", summary.q3Count], ["Q4", summary.q4Count],
    ["No SJR Quartile", summary.noSjrQuartileCount], ["Metrics Scopus", metricsSummary.scopusIndexedCount], ["Public Scopus", summary.scopusIndexedCount], ["Legacy conflicts", legacyConflicts],
    ["Current-only fallbacks", currentFallbacks], ["Historical unavailable", historicalUnavailable], ["Duplicate IDs", diagnostics.duplicateIds.length],
  ] as const;

  const exportAudit = () => {
    const rows = publications.map(publication => {
      const resolution = quality.get(publication.id); const exclusion = getPublicPublicationExclusionReason(publication);
      return { publicationId: publication.id, sequenceNumber: publication.publicationSequenceNumber, title: publication.title, publicationYear: publication.year ?? publication.publicationYear, status: publication.status, eligible: !exclusion, canonicalJournalId: resolution?.canonicalJournalId, historicalSjr: resolution?.historicalSjr, currentSjr: resolution?.currentSjr, displayedSjr: resolution?.displayedSjr, fallbackUsed: resolution?.fallbackUsed, legacyClassification: resolution?.legacyClassification, legacyConflict: resolution?.legacyConflict, scopusStatus: resolution?.scopusStatus, scopusEvidenceLevel: resolution?.scopusEvidenceLevel, scopusEvidence: resolution?.scopusEvidence, wos: { coverage: resolution?.wosCoverage, indexes: resolution?.wosIndexes }, abdcRank: resolution?.abdcRank, absGrade: resolution?.absGrade, exclusionReason: exclusion };
    });
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), identity: { activeAccountId, activeProfileId, displayName: scholarProfile.name, publicationStorageNamespace, demonstrationFallbackUsed }, counts: { admin: allAdmin.length, draft: diagnostics.draftRecords, hidden: diagnostics.hiddenRecords, private: diagnostics.privateRecords, deleted: diagnostics.deletedRecords, published: published.length, publicEligible: publicPortfolio.length, metricsTotal: published.length, publicHeaderTotal: summary.totalPublications, metricsScopus: metricsSummary.scopusIndexedCount, publicScopus: summary.scopusIndexedCount, metricsQuartiles: { q1: metricsSummary.q1Count, q2: metricsSummary.q2Count, q3: metricsSummary.q3Count, q4: metricsSummary.q4Count }, publicQuartiles: { q1: summary.q1Count, q2: summary.q2Count, q3: summary.q3Count, q4: summary.q4Count } }, collections: { adminIds: allAdmin.map(item => String(item.id)), publishedIds: published.map(item => String(item.id)), publicEligibleIds: publicPortfolio.map(item => String(item.id)), metricsCountedIds: published.map(item => String(item.id)), publicPageIds: publicPortfolio.map(item => String(item.id)), passedToRendererIds: mounted?.passedToRendererIds || [], mountedCardIds: mounted?.mountedIds || [] }, differences: { publishedMissingResolution: missingFromMetrics, eligibleMissingFromRenderer, eligibleMissingFromMounted, metricsQuartilePublicExclusions: quartileDifferences }, summary, domAudit: mounted, publications: rows }, null, 2)], { type: "application/json" });
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `scholarivo-publication-quality-audit-${new Date().toISOString().slice(0, 10)}.json`; link.click(); URL.revokeObjectURL(link.href);
  };

  return <SectionCard><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Publication Data Consistency</h2><p className="mt-1 text-xs text-muted-foreground">Owner-triggered audit of the active scholar repository, shared metrics/public selectors, quality resolver and latest public DOM capture.</p></div><div className="flex gap-2"><Button onClick={() => { requestPublicDomAudit(); setAuditRunAt(new Date().toISOString()); }}>Run Audit</Button><Button variant="outline" disabled={!auditRunAt} onClick={exportAudit}><Download className="mr-2 h-4 w-4"/>Export Diagnostic JSON</Button></div></div>{auditRunAt && <><div className="mt-3 grid gap-2 rounded-lg border bg-slate-50 p-3 text-xs sm:grid-cols-2 lg:grid-cols-3"><span><strong>Account:</strong> {activeAccountId}</span><span><strong>Profile:</strong> {activeProfileId}</span><span><strong>Name:</strong> {scholarProfile.name}</span><span><strong>Namespace:</strong> {publicationStorageNamespace}</span><span><strong>Demo fallback:</strong> {demonstrationFallbackUsed ? "Yes" : "No"}</span><span><strong>Audit:</strong> {auditRunAt}</span></div><div className="mt-3 flex flex-wrap gap-2">{checks.map(([label, status]) => <Badge key={label} variant="outline" className={statusClass(status)}>{label}: {status}</Badge>)}</div><div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4 xl:grid-cols-7">{metrics.map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-2"><span className="text-slate-500">{label}</span><strong className="block text-base">{value}</strong></div>)}</div><div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs"><strong>Set differences</strong><p>Published missing quality resolution: {missingFromMetrics.join(", ") || "None"}</p><p>Eligible missing from renderer input: {eligibleMissingFromRenderer.join(", ") || "None"}</p><p>Eligible missing from mounted cards: {eligibleMissingFromMounted.join(", ") || "None"}</p><p>Metrics-only quartile IDs: {Object.entries(quartileDifferences).map(([quartile, ids]) => `${quartile}: ${(ids as string[]).join(", ") || "None"}`).join(" · ")}</p>{mounted?.filtersActive && <p className="font-semibold">Latest public capture had filters active; clear filters and revisit Publications for the full mounted-card invariant.</p>}</div><div className="mt-4 max-h-[560px] overflow-auto rounded-lg border"><table className="w-full min-w-[2400px] text-xs"><thead className="sticky top-0 bg-slate-100 text-left"><tr>{["#", "ID / title", "Year", "Status", "Eligible", "Passed", "Mounted", "Canonical journal", "ISSN / eISSN", "Historical SJR", "Historical edition", "Current SJR", "Current edition", "Displayed", "Fallback", "Legacy", "Conflict", "Scopus", "Evidence level", "Reason / evidence"].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead><tbody>{publications.map(publication => { const resolution = quality.get(publication.id); const exclusion = getPublicPublicationExclusionReason(publication); const scopusDiagnostic = diagnostics.scopusClassification.find(item => item.id === publication.id); return <tr key={publication.id} className="border-t align-top"><td className="p-2 font-semibold">{publication.publicationSequenceNumber ?? "—"}</td><td className="p-2"><span className="font-mono">{String(publication.id)}</span><span className="mt-1 block max-w-[340px]">{publication.title || "Untitled"}</span></td><td className="p-2">{publication.year ?? publication.publicationYear ?? "—"}</td><td className="p-2">{publication.status || "—"}</td><td className="p-2">{exclusion ? "No" : "Yes"}</td><td className="p-2">{visibleIds.has(publication.id) ? "Yes" : "No"}</td><td className="p-2">{mountedIds.has(String(publication.id)) ? "Yes" : "No"}</td><td className="p-2">{resolution?.canonicalJournalId || "—"}</td><td className="p-2">{[publication.issn, publication.eissn].filter(Boolean).join(" / ") || "—"}</td><td className="p-2">{resolution?.historicalSjr.quartile || "—"}</td><td className="p-2">{resolution?.historicalSjr.editionYear || "—"}</td><td className="p-2">{resolution?.currentSjr.quartile || "—"}</td><td className="p-2">{resolution?.currentSjr.editionYear || "—"}</td><td className="p-2">{resolution?.quartileDisplayLabel || "—"}</td><td className="p-2">{resolution?.fallbackUsed ? "Current" : "No"}</td><td className="p-2">{resolution?.legacyClassification.value ? `${resolution.legacyClassification.originalField}: ${resolution.legacyClassification.value}` : "—"}</td><td className="p-2">{resolution?.legacyConflict ? "Conflict" : "None"}</td><td className="p-2">{resolution?.scopusStatus || "—"}</td><td className="p-2">{resolution?.scopusEvidenceLevel || "—"}</td><td className="max-w-[420px] p-2">{exclusion || scopusDiagnostic?.reason || resolution?.quartileTooltip || "Eligible"}</td></tr>; })}</tbody></table></div></>}</SectionCard>;
}
