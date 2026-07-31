# Scholarivo Architecture Audit

Audit date: 2026-07-18

## Safety baseline

The application uses the existing IndexedDB database `scholarivoScienceWideDB`, schema version 5. This refactor must not rename, recreate, clear, or migrate that database. Dataset code remains in `researchIntelligenceDatasetDb.ts`, `researchIntelligenceDatasetRepository.ts`, and the Dataset Centre/debugger modules. Scholar portfolio data is persisted through `ScholarDataContext` and existing localStorage keys; the refactor preserves those keys.

Expected owner-browser baseline: `edition_2025`, 466,646 authors, 352 thresholds, 2 Max-Log records, 1 FAQ document, 7 import sessions, 7 authoritative links, 0 orphan sessions, integrity Passed.

## Route audit

| Current route | Current page | Purpose | Duplication / issue | Final action | Replacement route | Data dependencies | Risk |
|---|---|---|---|---|---|---|---|
| `/admin`, `/admin/dashboard` | Dashboard | Scholar summary | Some actions duplicate destination pages | Keep | `/admin/dashboard` | ScholarDataContext, sync timestamps | Low |
| `/admin/profile` | Profile & Bio | Authoritative profile, identifiers, CV | CV upload stores metadata only | Keep | `/admin/profile` | `scholar_profile`, `education_list`, profile media keys | Medium |
| `/admin/performance`, `/admin/research-metrics` | Research Metrics | Metrics and citation growth | Sync and imports are separate pages | Merge/Redirect | `/admin/metrics` | `research_metrics`, citation growth, snapshots, sync keys | Medium |
| `/admin/citation-sync` | Citation Sync Centre | Google Scholar/Scopus sync | Duplicates metrics navigation | Redirect | `/admin/metrics?tab=citation-sync` | sync timestamps/settings/pending import | Low |
| `/admin/import-metrics`, `/admin/import-research-metrics` | Import Research Metrics | Metric imports | Duplicates metrics navigation | Redirect | `/admin/metrics?tab=import` | research metrics and snapshots | Low |
| `/admin/publications` | Publications | Publication records and imports | Citation shortcut points to old route | Keep | `/admin/publications` | `publications_list`, ownership services | Low |
| `/admin/projects` | Projects | Project management | Innovations have separate data/page | Merge | `/admin/projects?tab=projects` | `projects_list` | Medium |
| `/admin/innovations` | Innovations | Innovation records | Separate page/sidebar concept | Redirect/Merge | `/admin/projects?tab=innovations` | `innovations_list` | Medium |
| `/admin/teaching` | Teaching | Course records | Active nav bug from exact-route logic | Keep | `/admin/teaching` | `teaching_list` | Low |
| `/admin/experience` | Experience | Career records | No CV parser/review; invalid blank records render publicly | Keep/Repair | `/admin/experience` | `experience_list`, new CV review keys | High |
| `/admin/awards` | Awards | Award records | Layout inconsistency | Keep | `/admin/awards` | `awards_list` | Low |
| `/admin/gallery` | Gallery | Gallery records | Layout inconsistency | Keep | `/admin/gallery` | `gallery_list` | Low |
| `/admin/network` | Scholarivo Network | Connections/discovery/settings | Collaboration requests separate | Merge | `/admin/network` | network arrays/settings | Medium |
| `/admin/collaborations`, `/admin/collaboration-requests` | Collaboration Requests | Research inquiries | Duplicate sidebar destination | Redirect/Merge | `/admin/network?tab=requests` | `collaborations_list` | Low |
| `/admin/share-studio` | Share Studio | Scholar sharing tools | None material | Keep | same | ScholarDataContext | Low |
| `/admin/download-studio` | Download Studio | CV/profile exports | Not a CV upload/parser | Keep | same | ScholarDataContext | Low |
| `/admin/blog-studio` | Blog Studio | Blog content | None material | Keep | same | `blog_posts` | Low |
| `/admin/integrations` | Integrations & Data | Broad integration hub | Duplicates profile, metrics, publications | Redirect | `/admin/account` | integration-specific keys remain owned by pages | Low |
| `/admin/theme`, `/admin/theme-visibility` | Theme & Visibility | Appearance controls | Belongs with account settings | Redirect | `/admin/account` | `appearance_settings` | Low |
| `/admin/billing`, `/admin/plans-billing` | Billing | Scholar plan | Route aliases | Keep/Redirect | `/admin/billing` | `billing_plan` | Low |
| `/admin/settings`, `/admin/account-settings` | Account Settings | Scholar account | Route aliases | Keep/Redirect | `/admin/account` | `account_settings` | Low |
| `/admin/datasets` | Dataset Centre | Science-Wide imports and editions | Platform-owner tool in scholar shell | Move/Redirect | `/owner/datasets` | IndexedDB v5, dataset metadata key | High |
| `/admin/journal-rankings` | Journal Ranking Database | Journal matching/ranking | Platform-owner data controls | Move/Redirect | `/owner/datasets?source=journal-quality` | publications and ranking data | High |
| `/admin/research-intelligence` | Research Intelligence controls | Dataset/intelligence settings | Owner and scholar concerns mixed | Move | `/owner/research-intelligence` | RI settings and IndexedDB | High |
| `/admin/developer/dataset-debugger` | Dataset Debugger | Dataset diagnostics/controlled cleanup | Developer tool in scholar shell | Move/Redirect | `/owner/developer-tools/dataset-debugger` | IndexedDB v5, debugger audit keys | High |
| `/admin/links`, `/admin/timeline` | Legacy content pages | Links/timeline | Not in final scholar navigation | Redirect | `/admin/profile`, `/admin/dashboard` | existing context data | Low |

## Current persistence dependencies

Primary scholar keys include `scholar_profile`, `research_metrics`, `citation_growth_gs`, `citation_growth_scopus`, `publications_list`, `projects_list`, `innovations_list`, `teaching_list`, `experience_list`, `awards_list`, `gallery_list`, `collaborations_list`, `impact_snapshots`, network arrays/settings, appearance/account/billing/feature settings, and blog posts. Profile media uses `scholarivo_profile_photo` and `scholarivo_cv_meta`. Citation sync uses `scholarivo_last_*_sync_at`, `scholarivo_next_*_sync_available_at`, `scholarivo_sync_settings`, and `scholarivo_pending_synclens_import`.

Dataset-specific local keys include `scholarivo_dataset_slots_metadata`, `scholarivo_research_intelligence_settings`, `scholarivo_dataset_debug_logs_v1`, and `scholarivo_dataset_cleanup_audits_v1`. IndexedDB object stores and migrations remain untouched by this architecture refactor.

## Duplicate implementation findings

- Sidebar and route definitions are independent hardcoded lists.
- Owner authorization is split across `ownerAccess.ts` and direct localStorage checks.
- Research Metrics, Citation Sync, and Import Metrics are separate top-level admin pages.
- Projects and Innovations use separate pages despite separate preserved collections being suitable for tabs.
- Network and Collaboration Requests are separate pages.
- Integrations repeats controls owned by Profile, Publications, and Metrics.
- CV upload is centralized only at the media-storage hook level; no parser, diagnostics, candidate staging, or approval workflow exists.
- Public Experience renders every stored item, including structurally empty records.

## Migration principles

1. Add replacement routes and shells before redirects.
2. Preserve existing page components and storage keys; wrappers provide the new information architecture.
3. Owner access is provided through one replaceable identity context, not scattered localStorage checks.
4. Existing owner dataset pages are mounted in the owner shell without changing their database internals.
5. Invalid experience records are flagged and excluded from public rendering, never silently deleted.
6. No synthetic scholars, subscription metrics, dataset imports, or backend behavior are introduced.
