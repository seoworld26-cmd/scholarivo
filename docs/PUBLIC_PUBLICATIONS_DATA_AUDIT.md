# Public Publications Data Audit

## Authoritative publication source

Scholarivo's current local prototype has one live publication-record source:

- Storage: browser `localStorage`
- Key: `publications_list`
- Hydration and persistence: `ScholarDataContext`
- Admin consumer: `AdminPublications` reads `publications` from `useScholarData()`
- Public consumer: `PublicPublications` reads the same `publications` array from `useScholarData()`
- Public base selector: `getPubliclyVisiblePublications(publications)`

There is no IndexedDB publication object store and no separate public-profile publication copy. The current owner-browser count is therefore the number of rows in `publications_list`; the reported current count is 25. Runtime owner diagnostics must be used for the authoritative count because Codex's isolated browser does not contain the owner's localStorage.

## Journal-quality enrichment source

Publication quality is joined read-only from IndexedDB database `scholarivoRankingDB`, version 3. Its relevant stores are `journal_registry`, `publication_journal_matches`, `journal_dataset_editions`, `journal_dataset_records`, and the Web of Science evidence/event stores. These stores enrich publication records; they are not an alternative publication list.

Both admin and public cards now consume `PublicationQualityResolution` from the same resolver. `resolvePublicationSjrQuartile()` controls Q1-Q4, and `isPublicationScopusIndexed()` controls Scopus badges and totals.

## Non-authoritative and potentially stale sources

- `src/data/mockData.ts` contains six seed publications. It is used only by the explicit prototype initialization/reset path and for TypeScript shape compatibility. It is not read by the live public page.
- Research-metric snapshots are aggregate values and are not a publication-card source.
- Journal dataset records are journal classifications and must never be rendered as publication records.

No second persisted publication array or 12/13-row public snapshot was found.

## Rendering audit

The public page derives:

1. `publiclyVisiblePublications` from the complete context array.
2. `filtered` from that base using search, year, shared SJR quartile, and research area.
3. `sortedFiltered` from `filtered`.
4. Cards from one uncapped `sortedFiltered.map()` using `publication.id` as the React key.

No publication-card pagination, `slice`, page size, lazy loading, intersection observer, virtualization, fixed-height list, or overflow clipping exists. The application footer is outside the public page component and follows the completed card list.

## Prior inconsistencies

- The old summary and card badge paths used different quality rules. Admin cards read raw quartile/indexing fields while the public bar required a separate asynchronous result to mark both a verified quartile and Scopus status. A record could therefore display Q1 and Scopus in admin but contribute zero to the public Q1 bar.
- Earlier heading/card totals were calculated from different arrays. They now share the same public base selector.
- The reported approximately 13-card owner-browser state cannot be reproduced from the current source because the map is uncapped. The owner-only integrity panel now reports every publication ID, visibility field, exclusion reason, resolved SJR/Scopus status, duplicate ID, and rendered state so any persisted-record discrepancy is visible without deleting or rewriting data.

## Current-record checks

The owner-only panel under **Owner Control Panel → Platform Settings** performs the live 25-record audit. In the reported state:

- Sequence #24 must show exclusion reason `Draft`.
- Sequence #25 must show eligible/rendered `Yes` unless an explicit hidden, deleted, private, blocked, or non-Published field exists.
- A stored Q1 on #25 is resolved through the same shared SJR resolver used by its card and the bar.
- Scopus inclusion/exclusion is listed per publication with the stored evidence or canonical journal reason.

Duplicate and missing IDs are reported but never silently removed.

## Consolidation recommendation

Continue treating `ScholarDataContext.publications` as the sole local publication collection until a backend repository replaces it. When migrating, replace the context persistence adapter once; do not introduce a separate public publication cache. Keep public visibility and quality resolution as selectors over the authoritative records.
