# Journal Quality Integration Audit

## Current persisted path

Scholarivo keeps publication records in the `publications_list` localStorage key. Journal-quality data use IndexedDB database `scholarivoRankingDB` version 3. The relevant stores are `journal_dataset_editions`, `journal_dataset_records`, `journal_registry`, `publication_journal_matches`, `journal_match_reviews`, `wos_change_imports`, `wos_coverage_events`, `wos_verification_evidence`, `wos_verification_audits`, and `wos_title_relationships`. The legacy SJR compatibility stores are `journalRankings` and `rankingImports`.

The repaired flow is:

`active edition -> active records -> journal_registry -> verified publication_journal_matches -> canonicalJournalId -> shared publication-quality resolver -> cards and metrics`.

## Disconnects found

- Publication matching previously copied source-record fields such as `abdcRank` into match rows but did not persist a canonical journal ID. A publication therefore had no durable path to the canonical journal.
- The ABDC card hook read copied values directly from `publication_journal_matches`, while Publication Quality read only publication-local fields. A valid match could affect one surface and remain zero on another.
- Title normalization removed punctuation but did not make `and` equivalent to `&`. `Cogent Business and Management` therefore did not match `Cogent Business & Management` as a title candidate.
- Title-only candidates were written to `journal_match_reviews` without an owner route.
- dataset freshness and status components performed one IndexedDB read and could retain stale metadata. The status selection also preferred the newest non-archived failed upload over an older active edition.
- WoS baseline coverage and specific-index evidence were resolved in a separate path. Coverage-only data must never create SCIE, SSCI, ESCI, or AHCI.
- Publication Quality selectors used publication-local labels, so IndexedDB-backed ABDC/WoS classifications were invisible to aggregates.
- Publication cards had no persisted stable sequence number and therefore could only rely on row position if numbering were added naively.

## Matching rules after repair

Identifiers are normalized to eight ISSN characters. Titles use Unicode NFKC, decode common ampersand entities, lowercase, treat `&` and the word `and` as equivalent, remove punctuation, collapse whitespace, and trim. Exact ISSN/eISSN matches are verified. Title plus publisher can be verified under the existing workflow. A title-only match remains `review_required` until the owner approves it at `/owner/publication-quality/journal-matches`.

Approval stores an audited owner-verified match with `canonicalJournalId`, updates matching publication records with that ID, and propagates the link to publications with the same exact identifiers or normalized journal title. Rejection and deferral are retained in the review record.

## Shared resolver and visibility

`journalQualityResolver.ts` hydrates canonical fields from active verified classifications and applies official WoS events/evidence. Both badge hooks and Publication Quality consume its resolutions. Public quality totals include only records whose status is Published, which are visible (`showOnHomepage !== false`), and which are not deleted. Draft and hidden records are excluded from these public-facing totals.

The central `scholarivo:journal-quality-changed` event invalidates badge, metric, freshness, and status reads after dataset activation/archive, matching, owner review, and WoS changes. `scholarivo_journal_quality_revision` records the reason and timestamp for cross-tab invalidation.

## Metadata and UI safety

The owner match queue includes a non-mutating metadata-completeness audit for DOI, journal title, ISSN, eISSN, canonical link, and available candidates. Crossref remains an optional metadata-assistance source through the existing publication editor; no retrieved value is silently approved or used as a ranking source.

Dataset year is checked before staging and validation: it must be a reasonable four-digit year. File controls receive a consistent visible native-button style. Existing publications are backfilled once from their stored order with `publicationSequenceNumber`; new records receive `max + 1`, and sorting, filtering, hiding, editing, or deleting does not renumber survivors.

## WoS boundaries

The October 2024 coverage-only parser records general Web of Science coverage and no specific collection. SCIE/SSCI/ESCI/AHCI enter the resolver only from a full-classification active dataset, an applied official monthly change, or current approved official verification evidence. Monthly imports are append-only, checksum-protected, carry period and count metadata, retain predecessor information, and warn when an effective period is not later than the last applied period.

## Migration and operational risks

- No database version change or destructive migration is required. Existing stores and active SJR/ABDC records remain intact.
- Rebuilding `journal_registry` remains a potentially expensive operation and must continue to run only after explicit edition activation/archive, not during rendering.
- Canonical IDs are identifier-based where possible. Title-only canonical records require owner review because title changes and homonyms can otherwise merge unrelated journals.
- Existing verified match rows without `canonicalJournalId` remain readable through their dataset `recordId`; the next matching run upgrades them with a canonical ID.
- The real IndexedDB contents are browser-profile local. Activation of the parsed October 2024 baseline and approval of remaining title candidates must be performed by the owner in the normal browser; this code review does not mutate that browser database.
