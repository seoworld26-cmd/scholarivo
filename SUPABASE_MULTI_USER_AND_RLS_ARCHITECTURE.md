# Scholarivo Supabase Multi-User and RLS Architecture

Status: Phase 3.5 implementation prepared locally on 23 July 2026. The SQL migration has not been applied to a Supabase project and no production deployment was performed.

## 1. Authentication architecture

`src/lib/supabaseClient.ts` owns the single browser Supabase client. `src/context/CurrentUserContext.tsx` resolves the session, the authenticated `auth.users` identity, the owned `profiles` row, account role, scholar status, onboarding status, and public identity before protected routes render.

Production authentication uses Supabase email/password, email verification, password reset, token refresh, URL-session detection, and logout. Production never treats a browser-local role or profile record as authentication. `AdminLayout`, `OwnerOnlyRoute`, the Network, and public-profile audience resolution wait for the current session and scholar association.

The browser client accepts only `VITE_SUPABASE_URL` and an anon/publishable key. No service-role key, database password, JWT secret, or SMTP secret belongs in the frontend.

## 2. Development fallback

With no valid Supabase configuration and `import.meta.env.DEV === true`, the explicit `local-development` adapter remains active. It preserves:

- email: `dr.james@msu.edu.my`
- password: `demo1234`
- session key: `scholarivo_local_authenticated_session`
- stable local user ID: `local_owner_muhammad_ahmad`
- stable local scholar ID: `local_owner_profile`
- canonical local slug: `muhammad-ahmad`

The session is stored in `sessionStorage`, not `localStorage`, and is removed on logout. The adapter is unavailable in a production build. When valid Supabase variables are supplied during development, real Supabase authentication and repositories take precedence.

## 3. Account roles

`scholar_account_role` contains:

- `scholar`
- `platform_owner`
- `platform_admin`

New accounts default to `scholar`. The browser cannot update `account_role`; the column is excluded from the authenticated update grant. Owner checks also require an active profile. Initial owner assignment is therefore an explicit trusted database administration action.

## 4. Scholar status

`scholar_status` contains `pending`, `active`, `suspended`, `deactivated`, and `deleted`. New accounts are `pending`. Network membership requires:

- a valid authenticated user;
- `status = active`;
- `onboarding_status = completed`;
- a verified email timestamp;
- the platform Network flag enabled.

Suspended, deactivated, deleted, test, incomplete, and unverified profiles are excluded from the Network projection. Scholars cannot update their own `status`.

## 5. Ownership model

`profiles.auth_user_id` is a unique foreign key to `auth.users.id`. Every scholar-owned row references `profiles.id`, which is the stable scholar ID. `private.current_scholar_id()` resolves the caller’s scholar ID from `auth.uid()`.

Raw profile, identity, visibility, Network settings, metrics, content, migration runs, Saved Scholars, and Recently Viewed rows are owner-scoped by RLS. Public and Network clients do not read raw cross-scholar tables; they use bounded projections.

## 6. Table model

The additive migration creates:

| Table | Purpose |
| --- | --- |
| `profiles` | Auth ownership, role, status, onboarding, core profile fields |
| `scholar_public_identity` | Canonical slug and publication/search switches |
| `scholar_slug_history` | Permanently reserved prior slugs |
| `scholar_visibility_settings` | Versioned Phase 2 nested visibility JSON |
| `scholar_network_settings` | Discovery, matching, collaboration, and card configuration |
| `scholar_metric_summaries` | Visibility-aware summary metrics for bounded projections |
| `scholar_content_records` | Stable-ID publication, project, metric, and asset-reference payloads |
| `saved_scholars` | Private cross-device saved relationships |
| `recently_viewed_scholars` | Optional server model; not used by default |
| `platform_settings` | Public-safe platform flags and platform design settings |
| `browser_migration_runs` | Versioned migration checksum, inventory, conflicts, and status |
| `scholar_audit_log` | Owner-scoped operational audit events |

The existing Dataset Centre IndexedDB remains separate and unchanged:

- database: `scholarivoScienceWideDB`
- version: `5`
- stores: `scientist_dataset_editions`, `scientist_author_records`, `scientist_thresholds`, `scientist_maxlog_values`, `scientist_faq_documents`, `scientist_import_sessions`, `scientist_edition_component_links`, and `scholar_dataset_matches`

Journal-quality IndexedDB also remains separate. Phase 3.5 does not upload Dataset Centre or journal-ranking records.

## 7. Canonical slug model

`scholar_public_identity.public_slug` uses `citext`, a unique constraint, a case-insensitive unique index, a lowercase hyphenated format constraint, and a reserved-route list. `muhammad-ahmad` remains the canonical local identity.

`preserve_scholar_slug_history` stores the previous slug. `prevent_scholar_slug_reuse` rejects any current or historical slug reuse. `is_public_slug_available` checks current and historical reservations without disclosing another scholar’s identity.

## 8. Visibility model

The existing Phase 2 levels remain canonical:

- `public`
- `network`
- `private`

The full page, section, field, and content-default matrix is stored in `scholar_visibility_settings.settings_json`. Public/profile RPCs apply nested visibility before returning data. Missing or invalid visibility fails closed. The migration preserves local visibility values rather than resetting them.

Content rows also carry `visibility` and `publication_status`. Drafts remain owner-only. A published row is returned only when both row visibility and the caller’s audience permit it.

## 9. Audience resolution

`resolve_scholar_bundle` computes:

- `owner` only when the authenticated scholar ID equals the viewed scholar ID;
- `network` only for an active, verified, onboarded Network member;
- `public` otherwise.

Platform-owner status does not automatically grant owner visibility into another scholar’s private profile. The frontend repeats redaction for local development, but Supabase RPC enforcement is authoritative in production.

## 10. Directory projection

`search_scholar_network` returns a narrow card projection. It never returns auth IDs, email addresses, complete profiles, raw visibility JSON, raw Network settings, or private content.

Eligibility requires active status, completed onboarding, verified email, public enablement, Network visibility, a valid slug/name, and a non-test account. Self is excluded. Profile image, institution, designation, country, research fields, metrics, Scopus, and ORCID are individually visibility-gated before they can participate in search, filters, facets, recommendations, or output.

## 11. Search and pagination

Search, filters, sorting, recommendation scoring, self/test/status exclusion, and pagination execute in PostgreSQL before output. Query text is bounded to 100 characters. Page size is bounded to 1–24, defaulting to 12. Offset is non-negative. Stable name and scholar-ID tie-breakers prevent unstable ordering.

The frontend uses “Load More” and appends unique stable scholar IDs. It does not load all profiles and filter them in memory. Current UI facet labels are derived from the returned page; a future global-facet RPC would improve discovery across very large result sets without changing enforcement.

## 12. Saved Scholars

Saved Scholars are server-backed in production through:

- `set_saved_scholar`
- `list_saved_network_scholars`
- owner-only `saved_scholars` RLS

Self-save and duplicate pairs are blocked. A new save must target an active, verified, completed, non-test, public-enabled, Network-visible scholar. Saved relationships persist across sessions and devices. If a saved target later becomes ineligible, the relationship remains private but is omitted from the list projection.

Local saved IDs are not automatically migrated because legacy string IDs cannot be safely equated with server UUID scholar IDs. The migration preview reports them as skipped for manual mapping.

## 13. Recently Viewed choice

Recently Viewed remains browser-local by default. This is the privacy-first choice because it:

- does not create a cross-device browsing-history dataset;
- remains private to the browser;
- can be cleared;
- never exposes who viewed whom.

Production stores only target scholar UUIDs in the browser. `resolve_network_scholars` converts those IDs into a current, visibility-safe Network projection; stale local scholar summaries are not used. The optional `recently_viewed_scholars` table and RLS are present for a future explicit opt-in feature, but the application does not write to it.

## 14. Platform flags

The `scholar_network` row in `platform_settings` contains:

- `networkEnabled`
- `publicScholarSearchEnabled`
- `savedScholarsEnabled`
- `recommendationsEnabled`
- `collaborationDiscoveryEnabled`
- `followingEnabled`
- `profileReportingEnabled`
- `resultsPerPage`

All clients can read only rows marked `public_readable`. Only an active platform owner/admin can write, and `updated_by` must equal that caller’s scholar ID. Missing production flags fail closed for Network visibility.

`platform_design` uses the same table and owner policy. Public clients receive the normalized public design JSON; local development keeps the existing browser setting adapter.

## 15. Storage buckets

The migration creates private-by-default buckets:

- `scholar-public-assets`: JPEG, PNG, or WebP; maximum 5 MiB
- `scholar-private-files`: PDF, JPEG, PNG, or WebP; maximum 20 MiB

Paths are scholar-scoped: the first folder segment must be the stable scholar UUID. Public assets are readable publicly only for an active, public-enabled profile whose `profilePhoto` field audience is `public`. Active Network members can read `public` or `network` profile images. Owners can read/update/delete their own objects. Private files are owner-only.

The current UI upload surfaces are not yet wired to these buckets; no browser-local image or CV was uploaded automatically.

## 16. RLS policies

RLS is enabled on every new public table. Key policies are:

- `profiles_owner_select` and `profiles_owner_update`
- `public_identity_owner_all`
- `slug_history_owner_select`
- `visibility_owner_all`
- `network_settings_owner_all`
- `metric_summary_owner_all`
- `content_owner_all`
- `saved_owner_all`
- `recent_owner_all`
- public-safe and owner-only platform settings policies
- migration owner policies
- audit actor insert/select policies
- scholar-scoped Storage policies

No private scholar table uses `USING (true)`. Column grants prevent authenticated users from updating role, account status, auth ownership, verification state, or test-account state.

## 17. SQL functions

Functions use explicit `search_path = ''`, qualified object names, no dynamic SQL, restricted execution grants, and bounded outputs:

- `private.current_scholar_id`
- `private.is_platform_owner`
- `private.is_active_network_member`
- `private.can_view_visibility`
- `handle_new_auth_user`
- `preserve_scholar_slug_history`
- `prevent_scholar_slug_reuse`
- `get_public_platform_settings`
- `is_public_slug_available`
- `resolve_public_scholar` (identity-only)
- `resolve_scholar_bundle`
- `search_scholar_network`
- `set_saved_scholar`
- `list_saved_network_scholars`
- `resolve_network_scholars`
- `record_recent_scholar` (reserved for future opt-in)

Security-definer functions are used only where RLS-bypassing projection logic is necessary and return pre-redacted fields.

## 18. Indexes

Justified indexes cover:

- unique auth user ownership;
- case-insensitive canonical slug;
- public/Network identity eligibility;
- status/onboarding/verification eligibility;
- country and affiliation filters;
- primary research field;
- GIN research-interest, methods, and industries arrays;
- saved/recent owner and timestamp;
- content owner/type/visibility/status;
- migration owner/version/time;
- audit actor/time.

The Dataset Centre and journal-quality indexes were not changed.

## 19. Local migration

Owner route: `/owner/data-migration`.

The workflow:

1. inventories profile, identity/slug, visibility, Network settings, publications, projects, metrics, Saved Scholars, and profile-photo reference;
2. calculates a SHA-256 source checksum;
3. checks the authenticated server destination and slug reservation;
4. displays counts, sources, destinations, conflicts, duplicates, skipped rows, and visibility preservation;
5. requires an explicit resolution for every conflict: keep server, use browser-local, safely merge where supported, or skip;
6. requires the exact confirmation `MIGRATE PRESERVE LOCAL`;
7. creates/resumes a versioned `browser_migration_runs` record;
8. uses stable `(scholar_id, content_type, source_record_id)` upserts;
9. writes an audit record;
10. never deletes browser-local data.

“Merge” fills only empty server profile/Network fields and inserts only content IDs absent from the server. Metrics and visibility are never recalculated or silently merged. “Use browser-local” is explicit and owner-approved.

The operation is retry-safe but spans multiple PostgREST requests rather than one database transaction. A failure can therefore leave partial stable-ID writes; the run is marked failed and the same checksum can be retried safely after reviewing the fresh preview.

## 20. Rollback procedure

Before any database rollback:

1. disable `scholar_network.networkEnabled`;
2. stop production writes;
3. export affected tables and Storage metadata;
4. retain `auth.users`, `profiles`, stable scholar IDs, slugs, and slug history;
5. revert the frontend to the prior adapter build;
6. remove grants/policies/functions only after verifying no active client depends on them;
7. drop additive tables or enum types only with an approved backup and explicit data-retention decision.

Do not “roll back” by clearing browser storage, deleting Muhammad Ahmad, changing `/muhammad-ahmad`, dropping Dataset Centre IndexedDB, or using a destructive schema reset. Because this migration is additive, leaving unused tables in place is safer than immediate destructive removal.

## 21. Environment variables

See `.env.example`:

```text
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-or-publishable-key
VITE_APP_URL=http://localhost:5173
```

Use the project’s anon or publishable browser key only. Configure service-role, database, SMTP, and JWT secrets exclusively in trusted Supabase/server environments.

## 22. Development setup

Local adapter:

1. leave Supabase URL/key unset;
2. run `npm install`;
3. run `npm run dev`;
4. sign in with the development credentials.

Supabase development:

1. create a non-production Supabase project;
2. apply `supabase/migrations/202607230001_phase_3_5_multi_user_foundation.sql`;
3. configure Auth site URL and allowed redirects;
4. set the three public environment variables;
5. create/verify a user;
6. explicitly assign and activate a development owner in trusted SQL if owner routes are required;
7. complete onboarding;
8. preview browser migration before any write.

Do not create automatic seed users or place a real password in SQL.

## 23. Production requirements

Before deployment:

- apply and verify the migration in staging, then production;
- run authenticated/anonymous RLS tests against the real project;
- configure email verification and reset templates;
- configure production site URL and redirect allow-list;
- assign the initial owner through a trusted administrative process;
- activate intended scholar accounts;
- migrate Muhammad Ahmad once, preserving `muhammad-ahmad`;
- inspect migration preview and conflicts;
- verify Storage paths and signed/private downloads;
- configure environment variables in the deployment platform;
- confirm production fails closed with missing/invalid configuration;
- complete a backup and rollback rehearsal;
- review dependency audit findings;
- deploy only after owner approval.

## 24. Remaining limitations

- No Supabase project or CLI was available locally, so SQL syntax and policies have static tests but no live PostgreSQL/RLS execution test yet.
- Generic server content currently covers publications, projects, metrics, and asset references. Teaching, awards, experience, gallery, blog, innovations, citation history, and other legacy modules need typed server tables/adapters before production editing.
- External profile identifiers and social/contact fields are not yet represented in the new profile schema.
- Upload UI is not yet connected to Storage.
- Existing local Saved Scholar IDs require manual UUID mapping.
- Recently Viewed is intentionally not cross-device.
- Global directory facets are not yet returned independently of the current page.
- Browser migration is retry-safe but not one atomic SQL transaction.
- Initial owner assignment and account activation remain trusted manual operations.
- Dataset Centre and journal-quality systems remain browser IndexedDB systems by design in this phase.
- Vite reports a large main bundle; route-based code splitting remains future performance work.

## 25. Top-bar settings audit result

Existing platform-level controls found in `src/lib/platformDesignSettings.ts` and `src/pages/owner/OwnerPlatformDesignSettings.tsx`:

- `navigation.navTextColour`
- `navigation.activeItemColour`
- `navigation.activeItemBackground`
- `navigation.navBackground`
- `navigation.navBorderColour`
- `navigation.headerBehavior.navTextScale`
- logo scale, header density/height, spacing, compact mode, mobile mode, shadow, and transitions

Only the missing standard/base controls were added:

- `navigation.navTextSize`
- `navigation.navFontWeight`

No duplicate Network Profile settings were added. The owner controls remain in Platform Settings → Public Header → Navigation appearance, with preview, reset, section-safe Scholarivo defaults, and save.

## 26. Top-bar typography implementation

Recommended normalized defaults:

- inactive text size: `14px`
- font weight: `600`
- inactive text: `#475569`
- active text: `#2563EB`
- active background: `#EFF6FF`

Schema version 2 upgrades only the legacy pale default `#64748B` from schema version 1; an owner’s deliberate schema-version-2 custom colour is preserved. `ensureReadableTextColour` enforces a 4.5-oriented contrast floor against header and menu backgrounds. Desktop, compact-on-scroll, More, and mobile all use the same normalized tokens. Active items retain a pill/background or configured non-colour affordance, and keyboard focus rings remain visible.

Local browser verification passed at 320, 375, 390, 430, 768, 1100, and 1440 px without horizontal overflow. At 1100 px Network moved to the first More item; at 1440 px it appeared directly after Projects. Mobile and More resolved to 14 px, weight 600, `#475569`; the active item remained blue. Dark/system menu backgrounds use a computed readable foreground fallback.
