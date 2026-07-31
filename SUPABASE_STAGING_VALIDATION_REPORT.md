# Scholarivo Phase 3.5B Supabase Staging Validation Report

Status: **BLOCKED — staging project connection required**  
Validation date: 23 July 2026  
Scope: non-production Supabase staging activation only

This record intentionally does not claim live validation. No Supabase project URL, public key,
administration credential, database connection, project link, or CLI configuration was available
in the workspace when Phase 3.5B began. No remote migration, account creation, data upload, data
deletion, Auth configuration, DNS change, or deployment was attempted.

## 1. Validation date

23 July 2026, Asia/Kuala_Lumpur.

## 2. Staging project status

Blocked. No connected project could be identified as `Scholarivo Staging` or `Scholarivo
Development`. A project reference therefore could not be safely recorded, even in redacted form.

## 3. Migration applied

No. Applying the migration without identifying and backing up a clearly non-production project
would violate the Phase 3.5B staging rules.

## 4. Migration file and version

Prepared migration:
`supabase/migrations/202607230001_phase_3_5_multi_user_foundation.sql`.

The migration is still unapplied. Static hardening performed before first application:

- non-owner scholar bundles no longer return raw visibility settings JSON;
- private collaboration fields require the collaboration audience check;
- malformed boolean and integer directory filters no longer cause unsafe casts;
- query punctuation and repeated whitespace are normalized while remaining parameterized;
- public-asset update, delete, and read policies recheck the authenticated scholar folder;
- public image reads are restricted to the object currently attached to the profile;
- browser migration-run writes now require the current scholar to be a platform owner.

These changes were made to the original prepared migration because the owner explicitly confirmed
that it had not been applied to a live project.

## 5. Tables created

Live result: not tested. Static migration declares 12 tables:

`profiles`, `scholar_public_identity`, `scholar_slug_history`,
`scholar_visibility_settings`, `scholar_network_settings`,
`scholar_metric_summaries`, `scholar_content_records`, `saved_scholars`,
`recently_viewed_scholars`, `platform_settings`, `browser_migration_runs`, and
`scholar_audit_log`.

## 6. Functions created

Live result: not tested. Static review covers the prepared private helpers, Auth trigger, slug
triggers, public platform-setting projection, slug availability check, scholar resolvers,
Network search, Saved Scholars functions, Network relationship resolver, and optional recent-view
writer.

## 7. Policies created

Live result: not tested. Static checks confirm RLS declarations and owner-scoped policies without
`USING (true)`. PostgreSQL policy parsing and real JWT enforcement remain unverified.

## 8. Storage buckets created

Live result: not tested. The migration declares private buckets `scholar-public-assets` and
`scholar-private-files` with MIME and size restrictions.

## 9. Test accounts

None created. Required staging accounts Muhammad Ahmad, Sarah Hassan, Network Hidden Scholar, and
Suspended Scholar require staging-only email addresses and passwords supplied outside the
repository.

## 10. Owner assignment method

Not performed. Intended trusted SQL after the target Auth user exists:

```sql
update public.profiles
set account_role = 'platform_owner',
    status = 'active',
    onboarding_status = 'completed',
    updated_at = now()
where auth_user_id = '<staging-auth-user-uuid>';
```

Run only through an authenticated staging administrative channel. Never expose this operation in
the frontend.

## 11. Authentication results

Live signup and login: blocked. Local-development authentication remains available.

## 12. Email verification result

Not tested. Supabase Auth Site URL, redirect allow-list, and a staging email delivery path are
required.

## 13. Password reset result

Not tested. The frontend callback route exists, but live email generation, token use, expiry, and
reuse require staging Auth.

## 14. Session restoration result

Not tested against Supabase. The client is configured for session persistence, automatic token
refresh, and callback detection.

## 15. Logout result

Supabase multi-tab logout not tested. Local logout remains covered by regression tests and clears
the development session key.

## 16. Production fail-closed result

Static and build verification: passed. Missing Supabase configuration selects `unavailable`, not
`local-development`. The demo sign-in guard requires both Vite development mode and the local
adapter. Production-bundle inspection is recorded with the build results below.

## 17. Public audience result

Live result: not tested. Static hardening ensures non-owner bundle responses no longer return raw
visibility JSON.

## 18. Network audience result

Live result: not tested. A real verified, active, onboarded scholar JWT is required.

## 19. Owner audience result

Live result: not tested.

## 20. Suspended-user result

Live result: not tested. Static membership logic requires active status.

## 21. Cross-scholar write-denial result

Live result: not tested. Static RLS is owner-scoped. The credential-free harness
`scripts/validateSupabaseStaging.mjs` contains real-session denial checks for profile, slug,
visibility, migration, settings, and Storage operations.

## 22. Directory result

Live result: not tested. Static implementation performs eligibility filtering before pagination,
excludes self, and returns bounded projections.

## 23. Search and filter result

Live result: not tested. Invalid scalar filters were hardened to fail safely rather than raise cast
errors.

## 24. Pagination result

Live result: not tested. The SQL limit is bounded to 24 with stable name and scholar-ID
tie-breakers.

## 25. Saved Scholars cross-device result

Not tested. The server relationship uses stable scholar UUIDs and a unique owner/target pair.

## 26. Recently Viewed result

The approved privacy model is preserved: browser-local by default. No server-side tracking was
enabled.

## 27. Slug and slug-history result

Live result: not tested. Muhammad Ahmad remains `muhammad-ahmad` locally. Static constraints,
case-insensitive uniqueness, reserved-route rejection, history preservation, and history reuse
prevention remain present.

## 28. Muhammad Ahmad migration preview

Not generated against staging. The preview remains available locally at `/owner/data-migration`;
server conflict inspection requires an authenticated staging owner.

## 29. Muhammad Ahmad migration result

Not run. No profile was created or duplicated.

## 30. Migration retry result

Not tested live. The prepared workflow uses scholar ID, migration version, and source checksum as a
unique retry key and preserves browser-local data.

## 31. Profile-image Storage result

Local implementation completed but live validation blocked. Supabase mode now:

- accepts JPEG, PNG, or WebP up to 5 MiB;
- validates image dimensions where browser support exists;
- writes under the authenticated scholar UUID;
- stores the object path on the owner profile;
- creates short-lived signed display URLs;
- removes a replaced object only after the new profile attachment succeeds;
- does not fall back to browser-local profile images in Supabase mode.

## 32. Private Storage result

Live result: not tested. CV upload is explicitly disabled in Supabase mode until private-file
sharing and signed-download policies pass staging. It is not silently stored in browser storage.

## 33. Platform Settings result

Live result: not tested. Missing Network settings fail closed in the production adapter.

## 34. Top-bar settings result

Local regression coverage remains in place. Cross-session Supabase persistence is not tested.

## 35. Audit result

Live result: not tested. No audit event was fabricated.

## 36. Query/index observations

Only static review was possible. Declared indexes cover Auth ownership, slug resolution, Network
eligibility, country, affiliation, primary field, array discovery fields, Saved Scholars, recent
views, content ownership, migration lookup, and audit chronology. `EXPLAIN (ANALYZE, BUFFERS)`
requires the staging database and realistic fixtures.

## 37. Build result

Passed. `npm run build` completed with 2,761 modules transformed. Vite emitted the existing
large-chunk advisory for the main bundle; it did not emit a build error. A post-build scan
confirmed that the demo password, local-authentication session key, and “Continue as Demo
Scholar” pathway are absent from `dist`.

## 38. Test result

Passed locally: 100/100 repository tests, 9/9 focused Scholar Network tests, TypeScript
typechecking, and staging-harness syntax validation. The live staging harness was not executed
because its required staging environment variables are missing.

## 39. Lint result

No `lint` script exists in `package.json`.

## 40. Known limitations

- No staging connection, backup, migration, Auth configuration, or live RLS proof exists.
- The Supabase CLI, Docker, `psql`, and `pg_isready` are unavailable locally.
- The project directory has no `.git` metadata, so branch and working-tree provenance cannot be
  recorded.
- Email, WhatsApp, private-note, and Network-visible CV persistence are not yet represented by a
  fully live-validated server workflow.
- Browser migration spans multiple requests and is not one database transaction.
- Teaching, Awards, Experience, Gallery, Blog, Innovations, citation-history internals, Dataset
  Centre, and journal-quality datasets remain local or unsupported in Supabase editing mode.
- Live pagination requires enough synthetic staging fixtures.

## 41. Manual actions still required

1. Provide or create a clearly named non-production Supabase project.
2. Install/authenticate the Supabase CLI or provide an approved staging migration channel.
3. Link the project without committing temporary credentials.
4. Provide `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_APP_URL` locally.
5. Back up schema, rows, migration history, Storage metadata, and Auth user count.
6. Apply the migration and inspect every resulting object.
7. Configure exact staging Auth redirects.
8. Create the four staging-only accounts without storing passwords in the repository.
9. Assign the staging platform owner through a trusted administrative operation.
10. Run `npm run test:staging` with staging-only credentials supplied through environment
    variables.
11. Complete email, reset, multi-tab, multi-browser, image, private Storage, query-plan, migration,
    and rollback tests.

## 42. Rollback readiness

Documented only; not rehearsed. Disable `scholar_network`, stop writes, export affected rows and
migration history, retain Auth users, preserve stable UUIDs and slugs, switch the frontend back to
the local-development adapter, and preserve browser-local data. Do not drop Dataset Centre
IndexedDB, delete Muhammad Ahmad, or perform a destructive schema reset.

## 43. Phase 4 readiness decision

**BLOCKED.** The critical entry criteria require a migrated non-production project and live Auth,
RLS, Storage, Saved Scholar, migration retry, and cross-session validation.

## 44. Phase 3.5B Scholar Provisioning and Network Repair

Status: **REPAIR APPLIED; LIVE AUTHENTICATED VALIDATION BLOCKED.** Phase 4 remains prohibited.

### Root causes

- The applied `handle_new_auth_user()` trigger read only `display_name`, fell back to the email
  local-part, and created no `scholar_public_identity` row. This produced email-derived names and
  missing public slugs for new scholars.
- Supabase pages initially inherited the local prototype's global `scholar_profile`,
  `experience_list`, education, and mock-data state before authoritative hydration. The
  Supabase hydration gate and empty-state reset now prevent those values from rendering, and the
  remaining explicit affiliation-import action no longer inserts Muhammad Ahmad's demonstration
  institution, role, or country into an empty profile.
- Profile edits previously changed React state only. Authoritative saves now update
  `profiles.display_name` and profile fields, synchronize research interests, synchronize safe Auth
  display metadata, and refresh the shared current-scholar identity.
- The public-identity URL had no complete owner editing workflow and URL generation could fall
  through to `scholarivo.com` in local copies. Network Profile now exposes the canonical URL,
  availability check, confirmed update, and title-free regeneration using `VITE_APP_URL`, the
  configured public origin, or the current browser origin.
- The Network page rendered a sign-in-required result before Supabase session, scholar, membership,
  and directory resolution completed. It now has distinct resolving, member-access, anonymous,
  and RPC-error states based on the shared authentication context.
- The applied `search_scholar_network()` eligible projection did not alias the computed photo
  expression as `profile_photo_url`, although later CTEs referenced `e.profile_photo_url` and
  `f.profile_photo_url`. PostgreSQL accepted the PL/pgSQL function definition but the query fails
  when executed. The replacement uses explicit canonical aliases.
- Network listing and Network membership were conflated in UI updates and could issue two
  authoritative writes from stale state. Membership now depends on an authenticated active,
  onboarding-completed scholar and the platform feature; listing remains a separate opt-in.
  Public/Network switches now perform one authoritative public-settings write.

### Additive migration

Prepared:

`supabase/migrations/202607250001_phase_3_5b_scholar_provisioning_and_network_fix.sql`

The migration:

- idempotently ensures one profile, public identity, visibility row, and Network settings row;
- uses Auth `display_name`/`full_name`, never the email local-part as a display-name fallback;
- reserves an unpublished, unlisted, non-searchable, history-safe initial slug;
- repairs missing child rows without replacing scholar IDs;
- repairs the uniquely identified existing Sarah Hassan staging profile in place, sets the intended
  active/completed staging state, and assigns `sarah-hassan` only when it is not owned or protected
  by another scholar;
- does not automatically publish Sarah or enable her Network listing;
- preserves Muhammad Ahmad's account role, stable ID, canonical slug, content, metrics, and
  visibility;
- adds one authenticated atomic owner settings RPC;
- separates Network membership from listing visibility;
- replaces the bounded owner/public scholar resolver and Network directory projection without
  weakening RLS or returning Auth identifiers.

The migration passed `npx supabase db push --dry-run`, was applied successfully with
`npx supabase db push`, and is recorded as `202607250001` in both local and remote migration
history. A linked `npx supabase db lint --linked` run reported no schema errors.

### UI and repository corrections

- Signup sends both `display_name` and `full_name`.
- `profiles.display_name` is the primary display-name source; safe Auth metadata and `Scholar` are
  the only fallbacks. Avatar initials update from that same source.
- Owner preview can resolve an unpublished profile and is labelled
  `Owner Preview — Not Public`.
- `/signup` redirects to `/auth/signup`, and `signin` is reserved in both SQL and frontend slug
  validation.
- Profile completeness exposes red/amber/blue/green states with percentage and status text.
- Publication name-variation examples use Emily Carter/Carter, E. and are never stored as data.
- The approved auth theme now uses `100dvh` and compact short-desktop spacing while retaining mobile
  safe padding and natural scrolling for physically short viewports.
- Dashboard numeric selectors continue to normalize invalid or absent counts to zero.

### Live staging evidence collected

- Migration history: local and remote both contain applied `202607230001` and `202607250001`.
- Anonymous `resolve_public_scholar('muhammad-ahmad')` returned the stable scholar ID
  `bcaa26be-d75f-48e5-9918-d92393025f42`, canonical slug, and Muhammad Ahmad.
- Anonymous Muhammad bundle resolution returned an active, public-enabled, Network-visible profile.
- After repair, anonymous `resolve_public_scholar('sarah-hassan')` and bundle resolution still
  return no row, which is the expected public result while Sarah remains unpublished. The anonymous
  projection cannot distinguish that safe unpublished state from a missing identity row.
- Anonymous `search_scholar_network()` was denied with SQLSTATE `42501`, so no anonymous directory
  payload was exposed.
- Source tracing identified the exact Network runtime query defect: the missing
  `AS profile_photo_url` alias in the applied function.

### Automated results

- `npm test`: 114/114 passed.
- `node --test tests/scholarNetwork.test.mjs`: 9/9 passed.
- `npm run typecheck`: passed.
- No `lint` script exists in `package.json`.

### Remaining blockers

- No Sarah or Muhammad staging passwords and no service-role credential are available in this
  workspace. Therefore Sarah's private rows, Auth metadata, authenticated membership result, and
  the exact server error payload from her failing pre-repair Network call could not be read without
  guessing.
- Sarah's affiliation/designation was not cleared because the available anonymous projection cannot
  prove whether those values were inherited fixtures or values Sarah explicitly entered.
- Both scholars must complete the two-isolated-session matrix. Sarah must explicitly enable her
  public profile, Network listing, and minimum directory fields.
- Phase 3.5B must remain **BLOCKED**, not `STAGING VALIDATED`, until Sarah and Muhammad can each open
  `/network`, see the other eligible scholar, never see themselves, both enabled public profiles
  resolve anonymously, and anonymous Network access remains denied.

## 45. Phase 3.5B Network Research-Discovery Workflow Correction

Status: **IMPLEMENTED LOCALLY; TWO-SESSION LIVE RESULT BLOCKED.**

### Exact live SQL eligibility

The applied `public.search_scholar_network()` candidate CTE requires:

1. an inner-joined `scholar_public_identity` row;
2. an inner-joined `scholar_network_settings` row;
3. `profiles.status = 'active'`;
4. `profiles.onboarding_status = 'completed'`;
5. `scholar_public_identity.public_enabled = true`;
6. `scholar_public_identity.network_visible = true`;
7. a non-empty trimmed `profiles.display_name`;
8. a non-empty designation or affiliation;
9. `cardinality(scholar_network_settings.research_interests) > 0`;
10. candidate scholar ID different from the current viewer ID; and
11. `profiles.is_test_account = false`.

`allow_public_search`, `primary_research_field`, secondary fields, methods, industries,
`allow_research_discovery`, and `allow_recommendation_matching` are not candidate eligibility
predicates. The discovery and recommendation preferences control projection/matching behavior after
the candidate is eligible.

### Verified exclusion cause

- Sarah Hassan definitively fails predicate 9 because the inspected live row contains
  `research_interests = '{}'`. Her null primary field and empty secondary fields, methods, and
  industries do not themselves exclude her. If both her designation and affiliation are blank,
  predicate 8 is an additional failure; that private profile condition was not included in the
  supplied live inspection and is not inferred here.
- Muhammad Ahmad's exact failing private Network predicate could not be inspected with the available
  anonymous key. His public profile confirms a non-empty display name, designation, and affiliation,
  but the authenticated/private `scholar_network_settings.research_interests` value remains
  unverified. The implementation now displays the exact missing SQL-matched requirement to Muhammad
  after he signs in.

### Workflow correction

- Profile & Bio interests are persisted separately as
  `scholar_visibility_settings.settings_json.profileResearchInterests`.
- Saving Profile & Bio no longer silently overwrites custom
  `scholar_network_settings.research_interests`.
- Network Profile visibly edits primary field, secondary fields, Network research interests,
  methods, industries, research-discovery preference, and recommendation matching.
- `Use Profile Research Interests` explicitly copies Profile & Bio interests into the Network draft.
  The owner must select `Save Network Profile`; custom Network interests are not overwritten merely
  by editing Profile & Bio.
- `Save Network Profile` uses the existing authenticated
  `save_own_scholar_public_settings()` RPC. It then reads the owner-scoped
  `scholar_network_settings` row and replaces the draft with the authoritative returned values.
- The owner UI mirrors all non-viewer SQL candidate predicates and displays either
  `Eligible for Network directory` or `Incomplete Network profile`, with every missing requirement.
  Self-exclusion remains a viewer-side protection and is not shown as an owner-profile deficiency.

The live SQL function was not weakened or changed, so no additive migration was created. Migration
history remains aligned at `202607230001` and `202607250001`, with no pending migration.

### Validation

- Browser-local development workflow: an empty Network-interest list displayed
  `Incomplete Network profile` and the exact missing-interest requirement.
- Selecting `Use Profile Research Interests` changed the status to
  `Eligible for Network directory`; the explicit save action remained visible.
- Anonymous `/network` displayed the sign-in-required state with no console error.
- Live anonymous staging RPC remained denied with SQLSTATE `42501` and no payload.
- `npm test`: 118/118 passed.
- Focused Network/discovery tests: 13/13 passed.
- `npm run typecheck`: passed.
- `npm run build`: passed, with only the existing Vite large-chunk advisory.
- `npm run test:staging`: blocked before execution because the required Scholar A/B/D email and
  password environment variables are absent.

### Required owner-browser completion

1. Sarah opens Network Profile, copies or enters at least one Network research interest, resolves any
   other listed missing requirement, and selects `Save Network Profile`.
2. Muhammad performs the same owner diagnostic and save if his status is incomplete.
3. Refresh both isolated `/network` sessions and verify Sarah appears only to Muhammad and Muhammad
   appears only to Sarah.
4. Reconfirm anonymous denial.

Phase 3.5B remains **BLOCKED** until those four live outcomes are recorded.

## 46. Platform Owner Scholar Network Participation Follow-up

Status: **MIGRATION APPLIED; RECIPROCAL TWO-SESSION RESULT NOT YET VALIDATED.**

Validation date: 26 July 2026, Asia/Kuala_Lumpur.

### Exact asymmetric exclusion

The applied `public.search_scholar_network()` function does not compare
`profiles.account_role` with `scholar`, `platform_owner`, or `platform_admin`.
`private.current_scholar_id()` resolves the linked scholar using
`profiles.auth_user_id = auth.uid()`, and `private.is_active_network_member()` checks active and
completed scholar membership without an account-role exclusion.

Muhammad Ahmad is excluded from Sarah Hassan's results by this candidate predicate:

```sql
cardinality(ns.research_interests) > 0
```

The owner-browser inspection supplied for this follow-up showed Muhammad's authoritative
`scholar_network_settings.research_interests` as an empty array. His `platform_owner` role is not
the exclusion and was not changed. Sarah is visible to Muhammad because Sarah now satisfies the
candidate predicates. Both self-exclusions continue to use `p.id <> v_viewer`.

### RLS correction

Additive migration
`supabase/migrations/202607260001_phase_3_5b_platform_owner_network_participation.sql` was applied
to staging. It replaces the single `network_settings_owner_all` policy with explicit owner-scoped
SELECT, INSERT, and UPDATE policies. Each policy maps the target
`scholar_network_settings.scholar_id` to the authenticated user through
`profiles.auth_user_id = auth.uid()`. The UPDATE policy has matching `USING` and `WITH CHECK`
conditions.

The policies contain no account-role predicate, no global permissive condition, and do not disable
RLS. A linked `scholar`, `platform_owner`, or approved `platform_admin` scholar profile therefore
retains the same owner access to its Network settings row.

The migration did not modify profiles, roles, scholar IDs, slugs, public identities, content, or
Network settings data. Local and remote migration history both record `202607260001`. Linked
database lint reports no schema errors.

### Network Profile persistence correction

- The comma-separated secondary-field, Network-interest, methods, and industries controls now use
  controlled draft values. The explicit save action normalizes all four drafts into one immutable
  request before calling `save_own_scholar_public_settings()`.
- The page now displays persistent `Unsaved`, `Saving…`, `Saved successfully`, and visible failure
  states beside `Save Network Profile`.
- After the RPC succeeds, the repository rereads the authoritative
  `scholar_network_settings` row through owner RLS.
- The reread verifies the four discovery preferences, primary and secondary fields, interests,
  methods, industries, and collaboration preferences against the submitted values. A mismatch is
  reported instead of being displayed as a successful save.
- Profile & Bio research interests remain separate. `Use Profile Research Interests` copies them
  into the Network draft and still requires explicit save.

### Validation evidence

- User-supplied live direction: Muhammad sees Sarah; Sarah does not yet see Muhammad; neither
  scholar sees themselves.
- Anonymous local application connected to staging configuration: `/network` displayed
  `Scholar Network sign-in required` and returned no directory results.
- Production build: passed. Vite emitted only the existing large-chunk advisory.
- Typecheck: passed.
- Full automated suite: 120/120 passed.
- Focused Network-discovery suite: 6/6 passed.
- Migration dry run: passed.
- Migration application: passed.
- Linked migration history: local and remote contain `202607230001`, `202607250001`, and
  `202607260001`.
- Linked database lint: no schema errors.
- Credential-driven staging suite: blocked because the staging URL/key and Scholar A/B/D
  credential environment variables are absent.
- The available in-app browser profiles had no signed-in Muhammad or Sarah sessions. Muhammad's
  post-save `primary_research_field` and `research_interests`, and the reciprocal directory result,
  therefore could not be reread without fabricating authentication.

### Required live completion

1. Muhammad signs in without changing his `platform_owner` role.
2. He enters or copies at least one Network research interest, completes the intended discovery and
   collaboration fields, and selects `Save Network Profile`.
3. Confirm the visible `Saved successfully and refreshed from Supabase` status.
4. Refresh Muhammad's page and confirm `primary_research_field` is non-null and
   `research_interests` is non-empty.
5. In isolated sessions, confirm Muhammad sees Sarah but not himself, and Sarah sees Muhammad but
   not herself.
6. Reconfirm an anonymous `/network` session remains sign-in protected.

Phase 3.5B remains **BLOCKED**, not validated, until steps 4–6 are recorded from the real signed-in
staging sessions.
