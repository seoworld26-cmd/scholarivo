# Research Metrics Restructure

This change reorganises the scholar-facing Research Metrics module without deleting or rewriting existing data. Existing local-storage keys remain compatibility sources.

| Old field or function | Old location | New location | Source of truth | Migration status | Fallback behaviour |
|---|---|---|---|---|---|
| Core impact metrics | Research Metrics Overview/Performance | Research Metrics → Overview | `research_metrics`, approved sync/import values | Compatibility read retained | Legacy values remain visible with source labels |
| Homepage citation source | Performance and Settings | Overview (also retained in Citation Sync Settings) | Existing `default_citation_source` context persistence | No data migration | Existing selection is preserved |
| Import Metrics | Top-level Research Metrics tab | Citation Sync → Sync | Existing SyncLens/manual paste handlers | Old tab and routes redirect | `tab=import` becomes `tab=citation-sync&section=sync` |
| Google Scholar screenshot import | Import Metrics | Citation Sync → Google Scholar → Sync | Prototype only | Clearly marked unavailable | SyncLens JSON/manual paste remain available |
| Scopus screenshot import | Import Metrics | Citation Sync → Scopus → Sync | Prototype only | Clearly marked unavailable | SyncLens JSON/manual paste remain available |
| Yearly citation values | Performance | Citation Growth | `citation_growth_gs`, `citation_growth_scopus` | Keys unchanged | Unknown legacy origins are labelled Manual; snapshot matches are Derived |
| Citation growth revisions | None | Citation Growth edit workflow | Existing growth keys plus `scholarivo_citation_growth_revision_history_v1` | Additive history only | Previous values are retained before a revision |
| Quality totals | Performance manual inputs | Publication Quality | Published publication records and journal tags | Legacy manual totals are retained but no longer overwrite derived cards | Missing source tags produce zero/unresolved derived values, not fabricated data |
| Project counts | Academic Activity tab | Projects & Innovations | Structured project records | Old tab redirects to `/admin/projects` | No fallback to unrelated manual totals |
| Students supervised | Academic Activity tab | Teaching/supervision | Structured teaching/supervision records | Old field retained for compatibility | No structured records is reported honestly by the destination module |
| Research areas and identifiers | Research Profile tab | Profile & Bio | `scholar_profile` | Old tab redirects to `/admin/profile` | Existing profile arrays/identifiers are preserved |
| Collaboration countries | Research Profile tab | Profile/Network settings | Existing profile/metrics compatibility fields | No deletion | Existing values remain stored until a dedicated tag migration is introduced |
| Profile snapshots | Timeline/Performance | Research Metrics → Snapshots | `impact_snapshots` | Existing snapshots remain readable; sync-session snapshots are additive and idempotent | Legacy snapshot field names are read compatibly |
| Publication citation snapshots | Citation Sync history | Citation Sync → Publication Citation History | Per-publication `citationSnapshots` | Unchanged | Kept separate from profile snapshots |
| Scopus test-lock reset | Scholar Citation Sync Settings | Owner → Developer Tools → Sync Diagnostics | Existing local sync timing keys | Control relocated | No scholar-facing reset control remains |

No IndexedDB schema, Science-Wide dataset store, publication record, citation history, profile value, project record, or snapshot was deleted by this restructure.
