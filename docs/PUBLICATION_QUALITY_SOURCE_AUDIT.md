# Scholarivo Publication Quality Source Audit

## Scope and safety

This audit covers publication-quality classification and display. The implementation does not clear IndexedDB or localStorage, delete datasets, rewrite publication records, or overwrite historical classifications. Existing publication-level values are retained as legacy evidence and are not silently promoted to verified public classifications.

## Root cause of the Q1/Q2 disagreement

Two independent, timeless resolution paths existed:

1. Admin/public card code could read publication-level `quartile`, `manualQuartile`, `verifiedQuartile`, `scimagoQuartile`, or `sjrQuartile`.
2. `resolvePublicationSjrQuartile` preferred `canonicalJournal.sjrClassification`, which `rebuildCanonicalJournalRegistry` populated from the active SJR dataset without retaining an edition in the top-level field.

The first path supplied publication #25's Q1. The integrity path supplied Q2 from canonical journal `issn:23322039`. Neither value carried enough information at the display boundary to establish whether it represented SJR 2022 or the latest active SJR edition. The old resolver therefore compared values that could describe different dates as though they described one timeless fact.

The corrected resolver does not infer the edition behind Q1. In the owner's real browser, the diagnostic table now identifies whether an exact 2022 SJR record exists. If it does, Q1 can be `confirmed_historical`; if it does not, Q1 remains `unsupported` or `pending_review`. Likewise, Q2 is labelled with the edition read from `journal_dataset_editions`; it is not reported as SJR 2025 merely because 2025 is expected.

## Quartile source inventory

| Field / structure | Storage | Written by | Previous readers | Verified? | Edition-aware? | Correct role |
|---|---|---|---|---|---|---|
| `publication.quartile` | Scholar publication record / local application data | publication editor and imports | admin/public cards, dashboards, metrics, share cards | No, unless accompanied by evidence | Usually no | Legacy audit only unless confirmed |
| `publication.manualQuartile` | Scholar publication record | owner/scholar edit and legacy SJR review | old card and intelligence fallbacks | No | No | Legacy audit only |
| `publication.verifiedQuartile` | Scholar publication record | legacy SJR matcher | old cards and calculations | Partially | `scimagoSourceId` or `rankingYear` may identify year | Legacy evidence to reconcile |
| `publication.scimagoQuartile` | Scholar publication record | legacy matching/import | old cards and calculations | Partially | Not guaranteed | Legacy evidence to reconcile |
| `publication.sjrQuartile` | Scholar publication record | imports/older features | public research and research metrics | Not guaranteed | No guaranteed edition | Legacy evidence to reconcile |
| `publication.quartileSource` / `rankingSource` | Scholar publication record | editor/import | manual-vs-SCImago checks | Provenance label only | `rankingYear` may supply year | Audit context |
| `publication.rankingYear` / `scimagoSourceId` | Scholar publication record | legacy matcher | tooltip and match workspace | Supporting evidence | Sometimes | Edition hint, not classification by itself |
| `journal_dataset_records.quartile` | `scholarivoRankingDB` IndexedDB | SJR dataset importer | canonical-registry rebuild and edition-aware resolver | Yes after validated dataset activation | Yes via `editionId` | Authoritative SJR classification |
| `journal_dataset_editions.editionYear` | `scholarivoRankingDB` IndexedDB | dataset registry | activation, history, edition-aware resolver | Yes | Yes | Edition identity/effective ordering |
| `journal_registry.classifications[].quartile` | `scholarivoRankingDB` IndexedDB | canonical-registry rebuild | shared resolver | Yes for verified/owner-verified entries | Yes via `editionId`, enriched with edition year at read time | Canonical source link |
| `journal_registry.sjrClassification` | `scholarivoRankingDB` IndexedDB | canonical-registry rebuild | former shared resolver | Canonical but temporally ambiguous | No | Compatibility/current cache only; never historical proof |
| `JournalRanking.bestQuartile` | `scholarivoRankingDB.journalRankings` | legacy SJR import | legacy migration and ranking workspace | Dataset-derived | `rankingYear` | Historical compatibility source |
| mock-data `quartile` | source bundle | demo fixtures | demo UI | No production authority | No | Demo only |

Other direct consumers found during the audit included `AdminJournalRankings`, `AdminDashboard`, `PublicResearch`, `researchMetricsSelectors`, `researchIntelligenceCalculations`, `PublicationShareCardModal`, `AdminPublications`, and `PublicPublications`. Card, bar, diagnostics, public research and share-modal paths now receive the shared resolver output. The remaining legacy SJR review/editor fields intentionally remain visible for correction and audit; they are not public authority.

## Corrected data flow

```mermaid
flowchart LR
  A["Publication import / editor"] --> B["Publication metadata + retained legacy fields"]
  B --> C["Verified publication-journal match"]
  D["Immutable source dataset editions"] --> E["Edition-tagged journal dataset records"]
  C --> F["Canonical journal identity"]
  E --> F
  F --> G["Edition-aware shared quality resolver"]
  B --> G
  G --> H["Historical SJR"]
  G --> I["Current SJR"]
  G --> J["Scopus evidence status"]
  G --> K["WoS / ABDC / ISC status"]
  H --> L["Publication cards / public bar / CV and share data"]
  I --> M["Current-journal Research Intelligence"]
  G --> N["Owner diagnostics and audit export"]
```

## SJR resolution policy

The resolver stores separate `historicalSjr`, `currentSjr`, and `displayedSjr` objects. Each contains a quartile, edition year, source edition ID, match method and status.

- Publication cards, public portfolio, bar and share data use exact publication-year SJR.
- The owner default is publication-year with an explicitly labelled current fallback.
- A future edition is never described as the publication-year result.
- Public Research current-journal counts use `currentSjr`.
- If a publication-level legacy value and a canonical value claim the same edition and disagree, the resolver emits a conflict instead of silently selecting the legacy value.
- Archived SJR edition records remain in `journal_dataset_records` and are queried for historical resolution. Only the latest active SJR edition is marked current.

Owner settings live at **Owner Control Panel → Platform Settings → Publication Quality Resolution**. Diagnostics are on their own settings page rather than the default landing page.

## Scopus evidence audit

The old `isPublicationScopusIndexed` returned true for an SJR quartile, any Scopus text/boolean, or the mere presence of `scopusCitations` / `scopusCitationCount`. This inflated verified coverage and incorrectly coupled SJR ranking to Scopus source verification.

The corrected hierarchy is:

- Level A / verified: verified Scopus profile or CSV import, syntactically exact Scopus EID, active source-list match, or explicitly verified canonical source match.
- Level B / provisional: valid Scopus source URL or owner-approved evidence.
- Level C / insufficient alone: citation field, legacy boolean/text, SJR quartile, or unproven source metadata.

Only Level A contributes to `scopus: true` and the verified Scopus total. The owner audit export lists every evidence token and final status. Therefore records #22 and #23 cannot be counted as verified solely because a Scopus citation field exists. The corrected owner-browser totals must be read from the live diagnostics; this repository audit does not fabricate them.

## Dataset roles

- **SJR / SCImago** stores annual Q1–Q4 and SJR values by immutable edition. It supports historical and latest-current resolution.
- **Scopus Source Coverage** verifies source coverage and never supplies a quartile. The current data model accepts verified source-list evidence but no dedicated Scopus registry import module exists yet; that remains an explicit gap.
- **Web of Science** baseline provides general coverage unless collection evidence exists. Change events are matched by identifiers, ordered by source period, retain accepted/cease/production-delisting/editorial-delisting/title-change event types, and preserve effective/source/audit metadata.
- **ABDC** stores A*, A, B and C by periodic edition. Resolution uses the latest edition effective at the publication year; it is not described as annual.
- **ISC Master Journals List** supplies only `ISC Indexed`. It supplies no quartile or grade.

No active ABS, AJG, or Academic Journal Guide implementation/reference was found. Scholarivo supports ISC indexing verification; ABS/AJG is not included in the current platform version. ISC is not a replacement classification for ABS/AJG.

## Integrity model

Diagnostics now separate:

- eligible records versus card input;
- card/bar consistency;
- edition/source correctness;
- legacy conflicts;
- current-only fallbacks;
- unavailable historical editions;
- development-only unique mounted `data-publication-id` values.

The DOM audit is captured only in Vite development mode. It compares eligible IDs, IDs passed to the renderer, and unique mounted card IDs. Production does not expose DOM diagnostics. The public shell still renders the footer after the route's card content.

The JSON export contains publication identity, sequence, title/year, canonical link, historical/current/displayed SJR, fallback and legacy status, Scopus evidence/status, WoS, ABDC, ISC and conflicts. It excludes account data.

## Migration safety and remaining manual review

Legacy quartiles are represented as a read-only `legacyClassification` audit object with original field, value, import/source context and `resolutionStatus`. No publication record is mutated during resolution. A future owner-approved migration may persist `migratedAt`; this correction deliberately does not invent that timestamp or rewrite source records.

Publication #25 remains a required live-data review until the owner-browser export establishes:

1. whether `sjr-2022` (or another exact 2022 edition ID) contains ISSN 2332-2039 and which quartile it assigns;
2. the actual edition ID/year assigning canonical Q2;
3. whether legacy Q1 has dataset-backed provenance or is manual/unsupported.

The resolver then produces Scenario A, B, or C from evidence, without hardcoding Q1, Q2, 2022, 2025, or a Scopus total.
