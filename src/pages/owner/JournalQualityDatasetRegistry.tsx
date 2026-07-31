import { useEffect, useRef, useState } from "react";
import { Archive, CheckCircle2, ChevronDown, ChevronRight, Database, FileSpreadsheet, History, Play } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { JournalDatasetFreshness } from "@/components/journal-quality/JournalDatasetFreshness";
import { WosMonthlyChangesManager } from "@/components/journal-quality/WosMonthlyChangesManager";
import { useCurrentUser } from "@/context/CurrentUserContext";
import { useScholarData } from "@/context/ScholarDataContext";
import { activateJournalDatasetEdition, archiveJournalDatasetEdition, checksumFile, getJournalDatasetRecords, JOURNAL_SOURCE_CONFIG, listJournalDatasetEditions, migrateLegacySjrImports, parseJournalDataset, saveJournalDatasetEdition, savePublicationJournalMatches, type JournalDatasetEdition, type JournalDatasetRecord, type JournalDatasetSource, type JournalValidationReport, } from "@/lib/journalDatasetRegistry";
import { AdminJournalRankings } from "@/pages/admin/AdminJournalRankings";
import { getAllJournalRankings } from "@/lib/rankingDatabase";
import { ABDC_PARSER_NAME, ABDC_PARSER_VERSION, ABDC_VALIDATION_RULES_VERSION, createAbdcImportProfile, inspectAbdcWorkbook, saveAbdcImportProfile, type AbdcColumnMappings, type AbdcImportProfile, type AbdcWorkbookInspection } from "@/lib/abdcJournalDatasetParser";
import { normalizeSpreadsheetCell, readSpreadsheet } from "@/lib/genericSpreadsheetReader";
import { Link } from "react-router-dom";
import { listCanonicalJournals, normalizeJournalIdentifier, normalizeJournalTitle } from "@/lib/journalQualityResolver";
const sources: JournalDatasetSource[] = ["sjr", "web_of_science", "abdc", "abs"];
const nowYear = new Date().getFullYear();
type Draft = {
    file: File | null;
    year: string;
    publicationDate: string;
    notes: string;
    editionId?: string;
    report?: JournalValidationReport;
    preview?: JournalDatasetRecord[];
    yearWarning?: string;
    worksheetName?: string;
    inspection?: AbdcWorkbookInspection;
    warningsReviewed?: boolean;
    columnMappings?: AbdcColumnMappings;
    manualMappingUsed?: boolean;
    editionConflictConfirmed?: boolean;
    importProfile?: AbdcImportProfile;
};
const blankDraft = (): Draft => ({ file: null, year: String(nowYear), publicationDate: "", notes: "" });
const statusStyle: Record<string, string> = { active: "bg-emerald-100 text-emerald-800", validated: "bg-blue-100 text-blue-800", validated_with_warnings: "bg-amber-100 text-amber-800", schema_detected: "bg-cyan-100 text-cyan-800", mapping_required: "bg-orange-100 text-orange-800", uploaded: "bg-amber-100 text-amber-800", failed: "bg-red-100 text-red-800", archived: "bg-slate-100 text-slate-700", draft: "bg-slate-100 text-slate-700", validating: "bg-purple-100 text-purple-800" };
const displayStatus = (status?: string) => status ? status === "failed" ? "Validation Failed" : status.replaceAll("_", " ").replace(/^./, value => value.toUpperCase()) : "Missing";
const fmt = (value?: string) => value ? new Date(value).toLocaleString() : "—";
export function JournalQualityDatasetRegistry() {
    const user = useCurrentUser();
    const { publications, setPublications } = useScholarData();
    const [editions, setEditions] = useState<JournalDatasetEdition[]>([]);
    const [expanded, setExpanded] = useState<JournalDatasetSource>("sjr");
    const [drafts, setDrafts] = useState<Record<JournalDatasetSource, Draft>>({ sjr: blankDraft(), web_of_science: blankDraft(), abdc: blankDraft(), abs: blankDraft() });
    const [busy, setBusy] = useState<JournalDatasetSource | "matching" | null>(null);
    const [previewSource, setPreviewSource] = useState<JournalDatasetSource | null>(null);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [matchingSource, setMatchingSource] = useState<JournalDatasetSource | "all" | "unresolved">("all");
    const [matchingSummary, setMatchingSummary] = useState<Record<string, number> | null>(null);
    const [legacyOpen, setLegacyOpen] = useState(false);
    const [mappingOpen, setMappingOpen] = useState(false);
    const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const refresh = async () => setEditions((await listJournalDatasetEditions()).sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()));
    useEffect(() => { migrateLegacySjrImports(user.name).then(refresh).catch(error => toast.error(error?.message || "Journal dataset metadata is unavailable.")); }, [user.name]);
    const latest = (source: JournalDatasetSource) => editions.find(edition => edition.sourceType === source && edition.status === "active") || editions.find(edition => edition.sourceType === source && edition.status !== "archived") || editions.find(edition => edition.sourceType === source);
    const active = (source: JournalDatasetSource) => editions.find(edition => edition.sourceType === source && edition.status === "active");
    const selectFile = async (source: JournalDatasetSource, file: File | null) => {
        if (!file)
            return;
        const enteredYear = drafts[source].year.trim();
        if (!/^\d{4}$/.test(enteredYear) || Number(enteredYear) < 1900 || Number(enteredYear) > nowYear + 1) {
            toast.error("Dataset edition year is required and must be a reasonable four-digit year before choosing a file.");
            return;
        }
        setBusy(source);
        try {
            const checksum = await checksumFile(file);
            const existing = editions.find(edition => edition.checksum === checksum && edition.sourceType === source);
            if (existing && !["failed", "uploaded", "schema_detected", "mapping_required"].includes(existing.status)) {
                toast.error(`This file already exists as ${existing.datasetName} ${existing.editionYear}.`);
                return;
            }
            const year = Number(enteredYear);
            const id = existing?.id || `${source}-${year}-${checksum.slice(0, 12)}`;
            const uploadedAt = existing?.uploadedAt || new Date().toISOString();
            const filenameYear = Number(file.name.match(/(?:19|20)\d{2}/)?.[0] || 0);
            const publicationYear = Number(drafts[source].publicationDate.slice(0, 4) || 0);
            const indicatedYear = filenameYear || publicationYear;
            const yearWarning = indicatedYear && indicatedYear !== year ? `Possible edition-year mismatch: the selected file appears to be from ${indicatedYear}, but the entered dataset edition is ${year}.` : undefined;
            const inspection = source === "abdc" ? await inspectAbdcWorkbook(file, year) : undefined;
            const edition: JournalDatasetEdition = { id, sourceType: source, datasetName: source === "abdc" ? `${year} ABDC Journal Quality List` : source === "abs" ? `${year} ABS Journal List` : JOURNAL_SOURCE_CONFIG[source].name, editionYear: year, sourcePublicationDate: drafts[source].publicationDate, filename: file.name, fileType: file.name.split(".").pop()?.toLowerCase() || "", fileSize: file.size, checksum, uploadedBy: user.name, uploadedAt, recordCount: 0, validRecordCount: 0, invalidRecordCount: 0, status: inspection?.mappingRequired ? "mapping_required" : inspection ? "schema_detected" : "uploaded", validationWarnings: inspection?.mappingRequired ? ["The file was read successfully, but its columns could not be mapped confidently. Review the detected worksheet and column mapping."] : [], notes: drafts[source].notes, parserName: source === "abdc" ? ABDC_PARSER_NAME : undefined, parserVersion: source === "abdc" ? ABDC_PARSER_VERSION : "journal-registry-v1", schemaFingerprint: inspection?.schemaFingerprint, importProfileId: inspection?.appliedImportProfile?.id, automaticMappingConfidence: inspection?.automaticMappingConfidence, manualMappingUsed: false, validationRulesVersion: source === "abdc" ? ABDC_VALIDATION_RULES_VERSION : undefined };
            await saveJournalDatasetEdition(edition);
            setDrafts(current => ({ ...current, [source]: { ...current[source], file, editionId: id, yearWarning, inspection, worksheetName: inspection?.worksheetName, warningsReviewed: false, columnMappings: inspection?.columnMappings, manualMappingUsed: false, editionConflictConfirmed: !inspection?.editionConflicts.length, importProfile: inspection?.appliedImportProfile } }));
            await refresh();
            if (yearWarning)
                toast.warning(yearWarning);
            if (inspection?.possibleRevisionDate)
                toast.info(`Possible source revision date detected from filename: ${new Date(`${inspection.possibleRevisionDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Confirm it in Source publication date if appropriate.`);
            toast.success(existing ? "Existing failed upload is ready for revalidation." : "Upload metadata saved. Validate before activation.");
            if (inspection?.appliedImportProfile)
                toast.success(`Import profile applied: ${inspection.appliedImportProfile.profileName}`);
            if (inspection?.mappingRequired)
                toast.warning("The file was read successfully, but its columns could not be mapped confidently. Review the detected worksheet and column mapping.");
        }
        catch (error) {
            toast.error((error as Error).message);
        }
        finally {
            setBusy(null);
        }
    };
    const validate = async (source: JournalDatasetSource) => {
        const draft = drafts[source];
        if (!draft.file || !draft.editionId) {
            toast.error("Choose a file first.");
            return;
        }
        setBusy(source);
        try {
            const storedEdition = editions.find(item => item.id === draft.editionId);
            if (!storedEdition)
                throw new Error("Uploaded edition metadata was not found.");
            const formYear = Number(draft.year);
            if (!/^\d{4}$/.test(draft.year.trim()) || !Number.isInteger(formYear) || formYear < 1900 || formYear > nowYear + 1)
                throw new Error("Enter a valid dataset edition year before validation.");
            const inspection = source === "abdc" ? await inspectAbdcWorkbook(draft.file, formYear, draft.worksheetName, draft.inspection?.headerRow) : undefined;
            if (inspection?.editionConflicts.length && !draft.editionConflictConfirmed)
                throw new Error(`Edition conflict requires owner confirmation. Detected values: ${JSON.stringify(inspection.detectedEditionYears)}.`);
            const edition = { ...storedEdition, editionYear: formYear, datasetName: source === "abdc" ? `${formYear} ABDC Journal Quality List` : source === "abs" ? `${formYear} ABS Journal List` : storedEdition.datasetName, sourcePublicationDate: draft.publicationDate, notes: draft.notes };
            await saveJournalDatasetEdition({ ...edition, status: "validating" });
            const parsed = await parseJournalDataset(draft.file, source, edition.id, source === "abdc" ? { editionYear: formYear, worksheetName: inspection?.worksheetName, headerRow: inspection?.headerRow, columnMappings: draft.columnMappings, importProfileId: draft.importProfile?.id, automaticMappingConfidence: inspection?.automaticMappingConfidence, manualMappingUsed: draft.manualMappingUsed, editionConflictConfirmed: draft.editionConflictConfirmed } : undefined);
            const status = parsed.report.blockingErrors?.length || parsed.report.invalidRows > 0 || parsed.report.validRows === 0 ? "failed" : parsed.report.warningRows || parsed.report.warnings.length ? "validated_with_warnings" : "validated";
            await saveJournalDatasetEdition({ ...edition, status, validatedAt: new Date().toISOString(), recordCount: parsed.report.canonicalJournalCount ?? parsed.report.validRows, sourceRowCount: parsed.report.totalRows, canonicalRecordCount: parsed.report.canonicalJournalCount ?? parsed.report.validRows, mergedDuplicateRowCount: parsed.report.mergedDuplicateRows || 0, validRecordCount: parsed.report.validRows, invalidRecordCount: parsed.report.invalidRows, datasetMode: parsed.report.datasetMode, capabilities: parsed.report.capabilities, parserName: parsed.report.parserName || edition.parserName, parserVersion: parsed.report.parserVersion || edition.parserVersion, schemaFingerprint: parsed.report.schemaFingerprint, importProfileId: parsed.report.importProfileId, automaticMappingConfidence: parsed.report.automaticMappingConfidence, manualMappingUsed: parsed.report.manualMappingUsed, validationRulesVersion: parsed.report.validationRulesVersion, validationWarnings: [...parsed.report.warnings, ...(draft.yearWarning ? [draft.yearWarning] : [])], validationReport: parsed.report }, parsed.records);
            setDrafts(current => ({ ...current, [source]: { ...current[source], report: parsed.report, preview: parsed.preview, inspection, worksheetName: inspection?.worksheetName, warningsReviewed: !(parsed.report.warningRows || parsed.report.warnings.length) } }));
            await refresh();
            ["validated", "validated_with_warnings"].includes(status) ? toast.success(parsed.report.datasetMode === "coverage_only" ? "Coverage-Only — Ready for Review" : status === "validated_with_warnings" ? "Dataset validated with warnings. Review them before activation." : "Dataset validated. Review the preview before activation.") : toast.error(parsed.report.schemaClassification === "Ranking system review required" ? "Ranking system review required. The active ABDC dataset remains unchanged." : "Validation failed. No activation is permitted.");
        }
        catch (error) {
            const edition = editions.find(item => item.id === draft.editionId);
            const message = (error as Error).message;
            const mappingRequired = /mapping|required.*columns|plausible ABDC header/i.test(message);
            if (edition)
                await saveJournalDatasetEdition({ ...edition, status: mappingRequired ? "mapping_required" : "failed", validationWarnings: [message] });
            await refresh();
            mappingRequired ? toast.warning("The file was read successfully, but its columns could not be mapped confidently. Review the detected worksheet and column mapping.") : toast.error(message);
        }
        finally {
            setBusy(null);
        }
    };
    const activate = async (source: JournalDatasetSource, selectedEdition?: JournalDatasetEdition) => {
        const edition = selectedEdition || latest(source);
        if (!edition || !["validated", "validated_with_warnings"].includes(edition.status)) {
            toast.error("Validate this edition successfully before activation.");
            return;
        }
        const report = edition.validationReport;
        if (source === "abdc" && (!report?.worksheetName || report.detectedEditionYear !== edition.editionYear || report.blockingErrors?.length)) {
            toast.error("ABDC activation is blocked because the edition, worksheet or rating-column confirmation is incomplete.");
            return;
        }
        const confirmation = source === "web_of_science" ? `Dataset: Web of Science Coverage — October 2024\nEdition: ${edition.editionYear}\n${edition.datasetMode === "coverage_only" ? `Capability: General Web of Science coverage only\nSpecific SCIE/SSCI/ESCI/AHCI classification: Not available\nSource row count: ${(edition.sourceRowCount || 0).toLocaleString()}\nCanonical journal count: ${(edition.canonicalRecordCount || edition.recordCount).toLocaleString()}\nMerged duplicate count: ${(edition.mergedDuplicateRowCount || 0).toLocaleString()}\nUploaded on: ${fmt(edition.uploadedAt)}\n\nActivate as Coverage-Only Dataset?` : "Capability: Full index classification\n\nActivate this dataset?"}\n\nThe prior active edition will be archived, not deleted.` : source === "abdc" ? `Dataset: ${edition.datasetName}\nWorksheet: ${report?.worksheetName}\nEdition: ${edition.editionYear}\nJournal records: ${edition.recordCount.toLocaleString()}\nA*: ${(report?.counts["A*"] || 0).toLocaleString()}\nA: ${(report?.counts.A || 0).toLocaleString()}\nB: ${(report?.counts.B || 0).toLocaleString()}\nC: ${(report?.counts.C || 0).toLocaleString()}\nIdentifier warnings: ${(report?.identifierWarningRows || 0).toLocaleString()}\nSource revision date: ${edition.sourcePublicationDate || "not provided"}\n\nConfirm that warnings have been reviewed and activate this edition? The prior active ABDC edition will be archived, not deleted.` : `Activate ${edition.datasetName} ${edition.editionYear}? The prior active edition will be archived, not deleted.`;
        if (!window.confirm(confirmation))
            return;
        setBusy(source);
        try {
            await activateJournalDatasetEdition(edition.id, user.name);
            await refresh();
            toast.success("Dataset activated. Publication rematching is now available.");
        }
        catch (error) {
            toast.error((error as Error).message);
        }
        finally {
            setBusy(null);
        }
    };
    const archive = async (source: JournalDatasetSource) => { const edition = latest(source); if (!edition || edition.status === "archived")
        return; if (!window.confirm(`Archive ${edition.datasetName} ${edition.editionYear}? Records and history will be preserved.`))
        return; await archiveJournalDatasetEdition(edition.id); await refresh(); toast.success("Edition archived."); };
    const uploadMissing = (source: JournalDatasetSource) => { setExpanded(source); cardRefs.current[source]?.scrollIntoView({ behavior: "smooth", block: "start" }); };
    const runMatching = async () => {
        setBusy("matching");
        try {
            const selectedSources = matchingSource === "all" || matchingSource === "unresolved" ? sources : [matchingSource];
            const activeEditions = editions.filter(edition => edition.status === "active" && selectedSources.includes(edition.sourceType));
            if (!activeEditions.length)
                throw new Error("No active dataset is available for the selected source.");
            let records = (await Promise.all(activeEditions.map(edition => getJournalDatasetRecords(edition.id)))).flat();
            const canonicalJournals = await listCanonicalJournals();
            const canonicalByRecordId = new Map<string, string>();
            canonicalJournals.forEach(journal => journal.classifications.forEach(item => item.recordId && canonicalByRecordId.set(String(item.recordId), journal.id)));
            if (selectedSources.includes("sjr") && activeEditions.some(edition => edition.sourceType === "sjr" && edition.parserVersion === "legacy-sjr-v1")) {
                const activeSjr = activeEditions.find(edition => edition.sourceType === "sjr")!;
                const legacyRankings = (await getAllJournalRankings()).filter(ranking => ranking.rankingYear === activeSjr.editionYear);
                records = [...records, ...legacyRankings.map((ranking, index) => ({ id: ranking.id, editionId: activeSjr.id, sourceType: "sjr" as const, rowNumber: index + 1, title: ranking.title, titleKey: ranking.titleKey, issns: ranking.issns, indexes: [], publisher: ranking.publisher, country: ranking.country, sjr: ranking.sjr, quartile: ranking.bestQuartile, categories: ranking.categoriesRaw, raw: { ...ranking } }))];
            }
            let exactIssn = 0, eissn = 0, titleCandidates = 0, unresolved = 0, conflicts = 0;
            const matches: Array<Record<string, unknown>> = [];
            const sourceMetadata = (record: JournalDatasetRecord) => { const edition = activeEditions.find(item => item.id === record.editionId); return { canonicalJournalId: canonicalByRecordId.get(record.id), datasetMode: edition?.datasetMode, capabilities: edition?.capabilities, wosCategories: record.wosCategories || [], wosIndexes: edition?.capabilities?.indexClassification ? record.indexes : [], abdcRank: record.abdcRank, absGrade: record.absGrade }; };
            const checked = matchingSource === "unresolved" ? publications.filter(publication => !publication.verifiedJournalClassifications?.length) : publications;
            for (const publication of checked) {
                const pubIssns = [publication.issn, publication.eissn, publication.printIssn, publication.onlineIssn].map(normalizeJournalIdentifier).filter(Boolean);
                const titleKey = normalizeJournalTitle(publication.journal || publication.sourceTitle || publication.source || "");
                const publisherKey = normalizeJournalTitle(publication.publisher || "");
                const exact = records.filter(record => record.issns.some(issn => pubIssns.includes(normalizeJournalIdentifier(issn))));
                const titlePublisher = exact.length || !publisherKey ? [] : records.filter(record => normalizeJournalTitle(record.title) === titleKey && normalizeJournalTitle(record.publisher) === publisherKey);
                const title = exact.length || titlePublisher.length ? [] : records.filter(record => normalizeJournalTitle(record.title) === titleKey);
                if (exact.length) {
                    exactIssn++;
                    if (exact.some(record => record.eissn && pubIssns.includes(record.eissn.replace(/[^0-9X]/g, ""))))
                        eissn++;
                    if (new Set(exact.map(record => record.sourceType)).size < exact.length)
                        conflicts++;
                    for (const record of exact)
                        matches.push({ id: `${publication.id}:${record.sourceType}:${record.editionId}`, publicationId: publication.id, sourceType: record.sourceType, editionId: record.editionId, recordId: record.id, ...sourceMetadata(record), matchingMethod: "exact_issn", verificationStatus: "verified", matchedAt: new Date().toISOString() });
                }
                else if (titlePublisher.length) {
                    for (const record of titlePublisher)
                        matches.push({ id: `${publication.id}:${record.sourceType}:${record.editionId}:title-publisher`, publicationId: publication.id, sourceType: record.sourceType, editionId: record.editionId, recordId: record.id, ...sourceMetadata(record), matchingMethod: "normalized_title_publisher", verificationStatus: "verified", matchedAt: new Date().toISOString() });
                }
                else if (title.length) {
                    titleCandidates++;
                    for (const record of title.slice(0, 5))
                        matches.push({ id: `${publication.id}:${record.sourceType}:${record.editionId}:candidate`, publicationId: publication.id, sourceType: record.sourceType, editionId: record.editionId, recordId: record.id, ...sourceMetadata(record), matchingMethod: "normalized_title", verificationStatus: "review_required", matchedAt: new Date().toISOString() });
                }
                else
                    unresolved++;
            }
            await savePublicationJournalMatches(matches);
            const verifiedCanonicalByPublication = new Map(matches.filter(match => match.verificationStatus === "verified" && match.canonicalJournalId).map(match => [match.publicationId, match.canonicalJournalId]));
            if (verifiedCanonicalByPublication.size) setPublications(current => current.map(publication => verifiedCanonicalByPublication.has(publication.id) ? { ...publication, canonicalJournalId: verifiedCanonicalByPublication.get(publication.id), journalMatchStatus: "verified", journalMatchVerifiedAt: new Date().toISOString() } : publication));
            setMatchingSummary({ publicationsChecked: checked.length, exactIssnMatches: exactIssn - eissn, exactEissnMatches: eissn, canonicalJournalMatches: verifiedCanonicalByPublication.size, titleCandidates, approvedTitleMatches: 0, unresolvedPublications: unresolved, recordsUpdated: verifiedCanonicalByPublication.size, conflictingClassifications: conflicts });
            toast.success("Matching completed. Title-only candidates remain unapproved.");
        }
        catch (error) {
            toast.error((error as Error).message);
        }
        finally {
            setBusy(null);
        }
    };
    const activeCount = sources.filter(source => active(source)).length;
    const missingCount = sources.filter(source => !latest(source)).length;
    const pending = sources.filter(source => ["uploaded", "schema_detected", "mapping_required", "validated", "validated_with_warnings"].includes(latest(source)?.status || "")).length;
    const failed = sources.filter(source => latest(source)?.status === "failed").length;
    const wosEdition = latest("web_of_science");
    const wosCoverageLabel = wosEdition?.datasetMode === "coverage_only" && ["validated", "active"].includes(wosEdition.status) ? `${wosEdition.status === "active" ? "Active" : "Validated"} — Coverage Only` : null;
    return <PageContainer className="max-w-[1500px]"><PageHeader title="Journal Quality Dataset Registry" subtitle="Upload, validate, activate and manage journal indexing and ranking datasets used to verify Scholarivo publications." action={wosCoverageLabel ? <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"><Badge className="bg-amber-100 text-amber-800">{wosCoverageLabel}</Badge><p className="mt-1">{wosEdition?.sourceRowCount?.toLocaleString()} source rows · {wosEdition?.canonicalRecordCount?.toLocaleString()} canonical journals</p></div> : undefined}/>
    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,72fr)_minmax(260px,28fr)]"><div className="min-w-0 space-y-3">{sources.map(source => {
            const config = JOURNAL_SOURCE_CONFIG[source];
            const edition = latest(source);
            const draft = drafts[source];
            const open = expanded === source;
            return <div key={source} ref={element => { cardRefs.current[source] = element; }} className="scroll-mt-4 rounded-xl border bg-white shadow-sm"><button className="flex w-full items-start justify-between gap-3 p-4 text-left" onClick={() => setExpanded(open ? "sjr" : source)}><div className="flex min-w-0 gap-3"><FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600"/><div><h2 className="font-semibold text-slate-900">{config.name}</h2><p className="mt-0.5 text-xs text-slate-500">{config.description}</p></div></div><div className="flex shrink-0 items-center gap-2"><Badge className={edition ? statusStyle[edition.status] : "bg-red-50 text-red-700"}>{displayStatus(edition?.status)}</Badge>{open ? <ChevronDown className="h-4 w-4"/> : <ChevronRight className="h-4 w-4"/>}</div></button>{open && <div className="border-t p-4"><div className="grid gap-3 sm:grid-cols-2"><div><Label>Dataset edition year <span className="text-red-600">*</span></Label><Input className="mt-1 h-9" type="number" min={1900} max={nowYear + 1} required value={draft.year} onChange={event => setDrafts(current => ({ ...current, [source]: { ...current[source], year: event.target.value } }))}/></div><div><Label>Source publication date</Label><Input className="mt-1 h-9" type="date" value={draft.publicationDate} onChange={event => setDrafts(current => ({ ...current, [source]: { ...current[source], publicationDate: event.target.value } }))}/></div><div className="sm:col-span-2"><Label>Dataset file</Label><Input className="mt-1 h-10" type="file" accept={config.accepts} disabled={busy === source} onChange={event => selectFile(source, event.target.files?.[0] || null)}/></div><div className="sm:col-span-2"><Label>Notes</Label><Textarea className="mt-1 min-h-16" value={draft.notes} onChange={event => setDrafts(current => ({ ...current, [source]: { ...current[source], notes: event.target.value } }))}/></div>{source === "abdc" && draft.inspection && <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-950"><div className="grid gap-2 sm:grid-cols-3"><span><strong>Detected format:</strong> {draft.inspection.fileType.toUpperCase()}</span><span><strong>Detected worksheet:</strong> {draft.inspection.worksheetName}</span><span><strong>Detected header row:</strong> {draft.inspection.headerRow}</span><span><strong>Detected edition:</strong> {draft.inspection.ratingYear || draft.year}</span><span><strong>Mapping confidence:</strong> {draft.inspection.automaticMappingConfidence}% · {draft.inspection.schemaClassification}</span><span><strong>Applied import profile:</strong> {draft.importProfile?.profileName || "None"}</span><span><strong>Parser:</strong> {draft.inspection.parserName} {draft.inspection.parserVersion}</span><span><strong>Schema fingerprint:</strong> {draft.inspection.schemaFingerprint}</span><span><strong>Rating column:</strong> {draft.inspection.ratingHeader || "Not mapped"}</span></div><div className="mt-3"><Label>Worksheet to import</Label><select className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm" value={draft.worksheetName || draft.inspection.worksheetName} onChange={event => setDrafts(current => ({ ...current, [source]: { ...current[source], worksheetName: event.target.value, report: undefined, preview: undefined, warningsReviewed: false } }))}>{draft.inspection.worksheetCandidates.map(name => <option key={name} value={name}>{name === draft.inspection?.worksheetName ? `Automatically detected: ${name}` : name}</option>)}</select></div><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setMappingOpen(true)}>Review Mapping</Button><Button size="sm" variant="outline" disabled={!draft.columnMappings?.journalTitle || draft.columnMappings?.abdcRank === undefined} onClick={() => { const name = window.prompt("Import profile name", `ABDC Official Workbook — ${draft.year} Structure`); if (!name) return; const profile = createAbdcImportProfile({ ...draft.inspection!, columnMappings: draft.columnMappings || draft.inspection!.columnMappings }, name); saveAbdcImportProfile(profile); setDrafts(current => ({ ...current, [source]: { ...current[source], importProfile: profile } })); toast.success(`Import profile saved: ${profile.profileName}`); }}>Save Import Profile</Button><Button size="sm" variant="ghost" onClick={() => setDrafts(current => ({ ...current, [source]: { ...current[source], columnMappings: draft.inspection?.columnMappings, manualMappingUsed: false, importProfile: draft.inspection?.appliedImportProfile, report: undefined, preview: undefined } }))}>Reset Mapping</Button></div>{draft.inspection.editionConflicts.length > 0 && <label className="mt-3 flex items-center gap-2 rounded border border-amber-300 bg-amber-50 p-2"><input type="checkbox" checked={!!draft.editionConflictConfirmed} onChange={event => setDrafts(current => ({ ...current, [source]: { ...current[source], editionConflictConfirmed: event.target.checked } }))}/>Confirm edition {draft.year} after reviewing detected years: {JSON.stringify(draft.inspection.detectedEditionYears)}</label>}{draft.inspection.possibleRevisionDate && <p className="mt-2 text-amber-800">Possible source revision date detected from filename: {new Date(`${draft.inspection.possibleRevisionDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. This is not assigned automatically.</p>}</div>}</div>{edition && <div className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-3"><span><strong>Edition:</strong> {edition.editionYear}</span><span className="truncate"><strong>File:</strong> {edition.filename}</span><span><strong>Records:</strong> {edition.recordCount.toLocaleString()}</span><span><strong>Uploaded:</strong> {fmt(edition.uploadedAt)}</span><span><strong>Activated:</strong> {fmt(edition.activatedAt)}</span><span><strong>Validation:</strong> {edition.validRecordCount.toLocaleString()} valid / {edition.invalidRecordCount.toLocaleString()} invalid</span></div>}{draft.report && <ValidationSummary source={source} report={draft.report}/>} {source === "abdc" && draft.report && (draft.report.warningRows || draft.report.warnings.length) ? <label className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><input type="checkbox" checked={!!draft.warningsReviewed} onChange={event => setDrafts(current => ({ ...current, [source]: { ...current[source], warningsReviewed: event.target.checked } }))}/>I reviewed the identifier, duplicate and source-count warnings.</label> : null}<div className="mt-4 flex flex-wrap gap-2"><Button size="sm" onClick={() => validate(source)} disabled={!draft.file || busy === source}>Validate</Button><Button size="sm" variant="outline" onClick={() => setPreviewSource(source)} disabled={!draft.preview?.length}>Preview</Button><Button size="sm" variant="outline" onClick={() => activate(source)} disabled={!["validated", "validated_with_warnings"].includes(edition?.status || "") || (source === "abdc" && !!draft.report && !!(draft.report.warningRows || draft.report.warnings.length) && !draft.warningsReviewed)}>Activate</Button><Button size="sm" variant="outline" onClick={() => archive(source)} disabled={!edition || edition.status === "archived"}><Archive className="mr-1 h-3 w-3"/>Archive</Button><Button size="sm" variant="ghost" onClick={() => setHistoryOpen(true)}><History className="mr-1 h-3 w-3"/>View Import History</Button><Button size="sm" variant="ghost" onClick={() => { setMatchingSource(source); document.getElementById("journal-matching")?.scrollIntoView({ behavior: "smooth" }); }}><Play className="mr-1 h-3 w-3"/>Run Publication Matching</Button>{source === "sjr" && <Button size="sm" variant="ghost" onClick={() => setLegacyOpen(value => !value)}>Existing SJR match-review workspace</Button>}</div>{source === "sjr" && legacyOpen && <div className="mt-4 rounded-lg border"><AdminJournalRankings embedded/></div>}</div>}</div>;
        })}</div><aside className="min-w-0 xl:order-none"><SectionCard className="sticky top-4 p-4"><h2 className="flex items-center gap-2 font-semibold text-slate-900"><Database className="h-4 w-4 text-indigo-600"/>Journal Dataset Status</h2><div className="mt-3 grid grid-cols-2 gap-2 text-xs"><div className="rounded bg-emerald-50 p-2"><strong>{activeCount} of 4</strong><span className="block text-slate-500">Active datasets</span></div><div className="rounded bg-red-50 p-2"><strong>{missingCount}</strong><span className="block text-slate-500">Missing</span></div><div className="rounded bg-blue-50 p-2"><strong>{pending}</strong><span className="block text-slate-500">Pending activation</span></div><div className="rounded bg-amber-50 p-2"><strong>{failed}</strong><span className="block text-slate-500">Validation failures</span></div></div><div className="mt-4 space-y-3">{sources.map(source => { const edition = latest(source); return <div key={source} className="rounded-lg border p-3 text-xs"><div className="flex items-center justify-between gap-2"><strong>{JOURNAL_SOURCE_CONFIG[source].shortName}</strong><Badge className={edition ? statusStyle[edition.status] : "bg-red-50 text-red-700"}>{displayStatus(edition?.status)}</Badge></div>{edition ? <div className="mt-2 space-y-1 text-slate-500"><p>{edition.editionYear} · {edition.recordCount.toLocaleString()} records</p><p>Uploaded: {fmt(edition.uploadedAt)}</p><p>Activated: {fmt(edition.activatedAt)}</p></div> : <Button size="sm" variant="link" className="mt-1 h-auto p-0 text-xs" onClick={() => uploadMissing(source)}>Upload</Button>}</div>; })}</div><div className="mt-4 border-t pt-3"><JournalDatasetFreshness detailed/></div></SectionCard></aside></div>
    <WosMonthlyChangesManager />
    <SectionCard id="journal-matching"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="font-semibold">Publication Matching</h2><p className="text-xs text-muted-foreground">Exact identifiers are verified; normalized title matches are saved for owner review.</p></div><div className="flex flex-wrap gap-2"><select className="rounded-md border bg-white px-3 py-2 text-sm" value={matchingSource} onChange={event => setMatchingSource(event.target.value as typeof matchingSource)}><option value="all">Match all active sources</option><option value="sjr">Match SJR only</option><option value="web_of_science">Match Web of Science only</option><option value="abdc">Match ABDC only</option><option value="abs">Match ABS only</option><option value="unresolved">Match unresolved publications only</option></select><Button onClick={runMatching} disabled={busy === "matching"}><Play className="mr-1 h-4 w-4"/>Run Matching</Button><Button asChild variant="outline"><Link to="/owner/publication-quality/journal-matches">Review Title Candidates</Link></Button></div></div>{matchingSummary && <div className="mt-4 grid gap-2 sm:grid-cols-4 lg:grid-cols-7">{Object.entries(matchingSummary).map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><p className="text-[10px] capitalize text-slate-500">{label.replace(/([A-Z])/g, " $1")}</p><p className="font-semibold">{value.toLocaleString()}</p></div>)}</div>}</SectionCard>
    <HistoryDialog open={historyOpen} onOpenChange={setHistoryOpen} editions={editions} onActivate={edition => activate(edition.sourceType, edition)} onArchive={async (edition) => { await archiveJournalDatasetEdition(edition.id); await refresh(); }}/>
    <DatasetPreviewDialog source={previewSource} records={previewSource ? drafts[previewSource].preview || [] : []} onClose={() => setPreviewSource(null)}/>
    <AbdcMappingDialog open={mappingOpen} draft={drafts.abdc} onClose={() => setMappingOpen(false)} onApply={(inspection, mappings) => { setDrafts(current => ({ ...current, abdc: { ...current.abdc, inspection, worksheetName: inspection.worksheetName, columnMappings: mappings, manualMappingUsed: true, report: undefined, preview: undefined, warningsReviewed: false } })); setMappingOpen(false); }}/>
  </PageContainer>;
}
function AbdcMappingDialog({ open, draft, onClose, onApply }: { open: boolean; draft: Draft; onClose: () => void; onApply: (inspection: AbdcWorkbookInspection, mappings: AbdcColumnMappings) => void }) {
    const [worksheet, setWorksheet] = useState(""); const [headerRow, setHeaderRow] = useState(1); const [headers, setHeaders] = useState<string[]>([]); const [preview, setPreview] = useState<unknown[][]>([]); const [mappings, setMappings] = useState<AbdcColumnMappings>({}); const [inspection, setInspection] = useState<AbdcWorkbookInspection | null>(null); const [error, setError] = useState("");
    const load = async (sheetName: string, rowNumber: number) => {
        if (!draft.file) return;
        try { const document = await readSpreadsheet(draft.file); const sheet = document.sheets.find(item => item.name === sheetName) || document.sheets[0]; if (!sheet) return; const row = sheet.matrix[Math.max(0, rowNumber - 1)] || []; setHeaders(row.map((value, index) => normalizeSpreadsheetCell(value) || `Column ${index + 1}`)); setPreview(sheet.matrix.slice(rowNumber, rowNumber + 10)); const next = await inspectAbdcWorkbook(draft.file, Number(draft.year), sheet.name, rowNumber); setInspection(next); setMappings(next.columnMappings); setWorksheet(sheet.name); setHeaderRow(rowNumber); setError(""); } catch (reason) { setError((reason as Error).message); };
    };
    useEffect(() => { if (!open || !draft.file) return; const initialWorksheet = draft.worksheetName || draft.inspection?.worksheetName || ""; const initialRow = draft.inspection?.headerRow || 1; void load(initialWorksheet, initialRow); }, [open]);
    const fields: Array<[keyof AbdcColumnMappings, string, boolean]> = [["journalTitle", "Journal title", true], ["publisher", "Publisher", false], ["issn", "Print ISSN", false], ["eissn", "Online ISSN", false], ["abdcRank", "ABDC rank", true], ["forCode", "FoR", false], ["yearInception", "Inception year", false]];
    const canApply = mappings.journalTitle !== undefined && mappings.abdcRank !== undefined && !!inspection;
    return <Dialog open={open} onOpenChange={value => !value && onClose()}><DialogContent className="max-w-6xl"><DialogHeader><DialogTitle>Column Mapping Required</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">Review the detected worksheet, header row and column mappings. Journal title and ABDC rank are required.</p>{error && <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>}<div className="grid gap-3 sm:grid-cols-2"><div><Label>Worksheet</Label><select className="mt-1 w-full rounded-md border p-2 text-sm" value={worksheet} onChange={event => void load(event.target.value, headerRow)}>{(draft.inspection?.worksheetCandidates || [worksheet]).map(name => <option key={name}>{name}</option>)}</select></div><div><Label>Header row</Label><Input type="number" min={1} max={50} value={headerRow} onChange={event => { const value = Number(event.target.value); setHeaderRow(value); }} onBlur={() => void load(worksheet, headerRow)}/></div></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{fields.map(([field, label, required]) => <div key={field}><Label>{label}{required ? " *" : ""}</Label><select className="mt-1 w-full rounded-md border p-2 text-sm" value={mappings[field] ?? ""} onChange={event => setMappings(current => ({ ...current, [field]: event.target.value === "" ? undefined : Number(event.target.value) }))}><option value="">Not mapped</option>{headers.map((header, index) => <option key={`${field}-${index}`} value={index}>{header}</option>)}</select></div>)}</div><div className="overflow-auto rounded border"><table className="w-full min-w-[700px] text-xs"><thead><tr>{headers.map((header, index) => <th key={index} className="border-b p-2 text-left">{header}</th>)}</tr></thead><tbody>{preview.map((row, rowIndex) => <tr key={rowIndex} className="border-b">{headers.map((_, columnIndex) => <td key={columnIndex} className="p-2">{normalizeSpreadsheetCell(row[columnIndex]) || "—"}</td>)}</tr>)}</tbody></table></div><div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!canApply} onClick={() => inspection && onApply({ ...inspection, columnMappings: mappings, automaticMappingConfidence: Math.max(inspection.automaticMappingConfidence, canApply ? 70 : 0), mappingRequired: !canApply }, mappings)}>Apply Mapping</Button></div></DialogContent></Dialog>;
}
function DatasetPreviewDialog({ source, records, onClose }: { source: JournalDatasetSource | null; records: JournalDatasetRecord[]; onClose: () => void }) {
    const [filter, setFilter] = useState("all");
    const [page, setPage] = useState(0);
    useEffect(() => { setFilter("all"); setPage(0); }, [source]);
    const filtered = source === "abdc" ? records.filter(record => {
        if (filter === "all") return true;
        if (["A*", "A", "B", "C"].includes(filter)) return record.abdcRank === filter;
        if (filter === "identifier_warning") return record.identifierQuality === "identifier_warning";
        if (filter === "title_only") return record.identifierQuality === "title_only";
        if (filter === "duplicate") return record.validationWarnings?.some(warning => warning.includes("Duplicate identifier"));
        return true;
    }) : records;
    const pageSize = 25; const pageRecords = filtered.slice(page * pageSize, page * pageSize + pageSize); const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    return <Dialog open={!!source} onOpenChange={open => !open && onClose()}><DialogContent className="max-w-6xl"><DialogHeader><DialogTitle>{source ? JOURNAL_SOURCE_CONFIG[source].name : "Dataset"} Preview</DialogTitle></DialogHeader><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Bounded preview of the first {records.length} normalized valid records; 25 rows per page.</p>{source === "abdc" && <select className="rounded-md border bg-white px-3 py-2 text-xs" value={filter} onChange={event => { setFilter(event.target.value); setPage(0); }}><option value="all">All preview records</option><option value="A*">A*</option><option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="identifier_warning">Identifier warnings</option><option value="title_only">Title-only</option><option value="duplicate">Duplicate identifier</option></select>}</div><div className="max-h-[60vh] overflow-auto"><table className="w-full min-w-[900px] text-xs"><thead><tr className="border-b text-left"><th className="p-2">Journal Title</th><th className="p-2">Publisher</th><th className="p-2">ISSN</th><th className="p-2">eISSN</th>{source === "abs" && <th className="p-2">ABS Grade</th>}{source === "abdc" && <><th className="p-2">Year Inception</th><th className="p-2">FoR</th><th className="p-2">ABDC Rank</th><th className="p-2">Validation Status</th><th className="p-2">Warning</th></>}</tr></thead><tbody>{pageRecords.map(record => <tr key={record.id} className="border-b align-top"><td className="p-2">{record.title}</td><td className="p-2">{record.publisher || "—"}</td><td className="p-2">{record.printIssn || record.issns[0] || "—"}</td><td className="p-2">{record.eissn || "—"}</td>{source === "abs" && <td className="p-2 font-semibold">{record.absGrade || "—"}</td>}{source === "abdc" && <><td className="p-2">{record.yearInception || "—"}</td><td className="p-2">{record.fieldCode || "—"}</td><td className="p-2 font-semibold">{record.abdcRank}</td><td className="p-2">{record.validationStatus === "valid_with_warning" ? "Valid with warning" : "Valid"}</td><td className="max-w-64 p-2 text-amber-700">{record.validationWarnings?.join(" · ") || "—"}</td></>}</tr>)}</tbody></table></div><div className="flex items-center justify-end gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(value => value - 1)}>Previous</Button><span className="text-xs">Page {page + 1} of {pageCount}</span><Button size="sm" variant="outline" disabled={page + 1 >= pageCount} onClick={() => setPage(value => value + 1)}>Next</Button></div></DialogContent></Dialog>;
}
function ValidationSummary({ source, report }: {
    source: JournalDatasetSource;
    report: JournalValidationReport;
}) {
    const labels: Array<[
        string,
        number
    ]> = [[source === "web_of_science" ? "Total source rows" : "Total rows", report.totalRows], [source === "web_of_science" ? "Valid source rows" : "Valid rows", report.validRows], [source === "web_of_science" ? "Invalid source rows" : "Invalid rows", report.invalidRows], ["Duplicate ISSN occurrences", report.duplicateIssns], ["Missing both ISSN and eISSN", report.missingIssns], ["Missing titles", report.missingTitles], ["Invalid ISSN values", report.invalidIssnValues || 0]];
    if (source === "web_of_science") {
        labels.push(["Canonical journals", report.canonicalJournalCount || 0], ["Merged duplicate rows", report.mergedDuplicateRows || 0], ["Subject-category count", report.subjectCategoryCount || 0]);
        for (const key of ["SCIE", "SSCI", "ESCI", "AHCI"])
            labels.push([`${key} count`, report.counts[key] || 0]);
    }
    if (source === "abdc") {
        labels.push(["Warning rows", report.warningRows || 0], ["Title-only identifier records", report.titleOnlyRecords || 0], ["Identifier-format warnings", report.identifierWarningRows || 0], ["Duplicate identifier warnings", report.duplicateIdentifierWarnings || 0], ["Normalized records", report.normalizedRecordCount || report.validRows]);
        for (const key of ["A*", "A", "B", "C"])
            labels.push([`${key} count`, report.counts[key] || 0]);
    }
    if (source === "abs") for (const key of ["4*", "4", "3", "2", "1"]) labels.push([`ABS ${key}`, report.counts[key] || 0]);
    labels.push(["Unrecognized values", report.unrecognizedValues]);
    return <div className="mt-3 rounded-lg border p-3"><h3 className="text-xs font-semibold uppercase text-slate-500">Validation report</h3>{source === "web_of_science" && <div className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-900"><strong>Dataset mode:</strong> {report.datasetMode === "coverage_only" ? "Coverage-only" : "Full index classification"}<span className="ml-3"><strong>Index classification available:</strong> {report.capabilities?.indexClassification ? "Yes" : "No"}</span>{report.detectedHeaders?.length ? <span className="mt-1 block"><strong>Detected headers:</strong> {report.detectedHeaders.join(", ")}</span> : null}</div>}{source === "abdc" && <div className="mt-2 grid gap-1 rounded-md bg-blue-50 p-2 text-xs text-blue-950 sm:grid-cols-3"><span><strong>Dataset:</strong> {report.detectedEditionYear} ABDC Journal Quality List</span><span><strong>Worksheet:</strong> {report.worksheetName}</span><span><strong>Header row:</strong> {report.headerRow}</span><span><strong>Data range:</strong> {report.firstDataRow}–{report.lastDataRow}</span><span><strong>Rating column:</strong> {report.ratingHeader}</span><span><strong>Dataset edition:</strong> {report.detectedEditionYear}</span><span><strong>Schema:</strong> {report.schemaClassification || "—"}</span><span><strong>Mapping confidence:</strong> {report.automaticMappingConfidence ?? 0}%</span><span><strong>Import profile:</strong> {report.importProfileName || "None"}</span><span><strong>Parser:</strong> {report.parserName} {report.parserVersion}</span><span><strong>Manual mapping:</strong> {report.manualMappingUsed ? "Yes" : "No"}</span><span><strong>Fingerprint:</strong> {report.schemaFingerprint}</span></div>}<div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">{labels.map(([label, value]) => <div key={label}><span className="text-slate-500">{label}</span><strong className="block">{value.toLocaleString()}</strong></div>)}</div>{report.warnings.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-amber-700">{report.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}</div>;
}
function HistoryDialog({ open, onOpenChange, editions, onActivate, onArchive }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    editions: JournalDatasetEdition[];
    onActivate: (edition: JournalDatasetEdition) => void;
    onArchive: (edition: JournalDatasetEdition) => void;
}) {
    const [reportEdition, setReportEdition] = useState<JournalDatasetEdition | null>(null);
    const [historyPreview, setHistoryPreview] = useState<{
        edition: JournalDatasetEdition;
        records: JournalDatasetRecord[];
    } | null>(null);
    const exportMetadata = (edition: JournalDatasetEdition) => { const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([JSON.stringify(edition, null, 2)], { type: "application/json" })); link.download = `${edition.id}-audit.json`; link.click(); URL.revokeObjectURL(link.href); };
    return <><Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-6xl"><DialogHeader><DialogTitle>Journal Dataset Import History</DialogTitle></DialogHeader><div className="max-h-[65vh] overflow-auto"><table className="w-full min-w-[1050px] text-xs"><thead><tr className="border-b text-left"><th className="p-2">Source</th><th className="p-2">Edition</th><th className="p-2">Filename</th><th className="p-2">Uploaded</th><th className="p-2">Activated</th><th className="p-2">Records</th><th className="p-2">Valid / invalid</th><th className="p-2">Status</th><th className="p-2">Uploaded by</th><th className="p-2">Actions</th></tr></thead><tbody>{editions.map(edition => <tr key={edition.id} className="border-b"><td className="p-2">{JOURNAL_SOURCE_CONFIG[edition.sourceType].shortName}</td><td className="p-2">{edition.editionYear}</td><td className="max-w-44 truncate p-2">{edition.filename}</td><td className="p-2">{fmt(edition.uploadedAt)}</td><td className="p-2">{fmt(edition.activatedAt)}</td><td className="p-2">{edition.recordCount.toLocaleString()}</td><td className="p-2">{edition.validRecordCount.toLocaleString()} / {edition.invalidRecordCount.toLocaleString()}</td><td className="p-2"><Badge className={statusStyle[edition.status]}>{displayStatus(edition.status)}</Badge></td><td className="p-2">{edition.uploadedBy}</td><td className="p-2"><div className="flex gap-1"><Button size="sm" variant="ghost" title="View Validation Report" disabled={!edition.validationReport} onClick={() => setReportEdition(edition)}><CheckCircle2 className="h-3 w-3"/></Button><Button size="sm" variant="ghost" title="Preview Records" onClick={async () => setHistoryPreview({ edition, records: await getJournalDatasetRecords(edition.id, 30) })}>Preview</Button><Button size="sm" variant="ghost" title="Activate" disabled={!["validated", "validated_with_warnings"].includes(edition.status)} onClick={() => onActivate(edition)}>Activate</Button><Button size="sm" variant="ghost" title="Archive" disabled={edition.status === "archived"} onClick={() => onArchive(edition)}>Archive</Button><Button size="sm" variant="ghost" title="Export Audit Metadata" onClick={() => exportMetadata(edition)}>Export</Button></div></td></tr>)}</tbody></table></div></DialogContent></Dialog><Dialog open={!!reportEdition} onOpenChange={value => !value && setReportEdition(null)}><DialogContent><DialogHeader><DialogTitle>Validation Report</DialogTitle></DialogHeader>{reportEdition?.validationReport ? <ValidationSummary source={reportEdition.sourceType} report={reportEdition.validationReport}/> : <p>No structured report is available for this legacy edition.</p>}</DialogContent></Dialog><Dialog open={!!historyPreview} onOpenChange={value => !value && setHistoryPreview(null)}><DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>Record Preview</DialogTitle></DialogHeader><p className="text-xs text-muted-foreground">First 30 stored valid records for {historyPreview?.edition.datasetName}.</p><div className="max-h-[55vh] overflow-auto"><table className="w-full text-xs"><tbody>{historyPreview?.records.map(record => <tr key={record.id} className="border-b"><td className="p-2">{record.title}</td><td className="p-2">{record.issns.join(", ")}</td></tr>)}</tbody></table></div></DialogContent></Dialog></>;
}
