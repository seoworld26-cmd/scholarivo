# Scholarivo Scholar Network Architecture

## Status and scope

Phase 3 implements a professional local-browser MVP for authenticated scholar discovery. It preserves the Phase 1 canonical scholar URL architecture and the Phase 2 audience matrix. It does **not** claim to be a production multi-user backend: registry records, directory summaries, preferences, saved relationships, recent views, feature flags, and bounded analytics currently live in browser storage.

Following, notifications, profile reporting, blocking enforcement, moderation queues, cross-device persistence, and server-side access control are deliberately deferred.

## Canonical routes

- `/network` is the single Scholar Network directory route.
- `/{publicSlug}` is the single canonical scholar-profile route opened by every Network card.
- `/{publicSlug}/network` is compatibility-only and redirects to `/network`; it does not render a second directory or profile.
- `/admin/network` is the scholar-owned Network Profile and visibility workspace.
- `/owner/network` contains platform feature controls only.

Static platform routes remain declared before `/:publicSlug`, preventing names such as `network`, `admin`, and `owner` from being consumed as scholar slugs.

## Access model

The authoritative directory is authenticated-only. Access requires:

1. an authenticated current user;
2. an active public scholar identity owned by that user;
3. the platform Network feature flag to be enabled.

Anonymous callers receive an authentication-required state with no directory items or facets. UI navigation is convenience only; the repository also fails closed for public audiences.

The current local MVP cannot provide real server confidentiality because browser storage is inspectable by the browser user. Production must enforce authentication and row policies before returning directory payloads.

## Directory eligibility

A directory candidate must have:

- `status === "active"`;
- `visibility.publicEnabled === true`;
- `visibility.networkVisible === true`;
- a valid, non-reserved canonical slug;
- a non-empty display name;
- enough profile content for a useful card: affiliation, designation, visible research interests, or a real publication count.

The viewer is excluded by stable scholar ID. Saved and recent lists also exclude self. Registry and summary persistence replace records by stable ID, preventing duplicate cards during normal writes.

Public search and authenticated Network listing are separate permissions. `allowPublicSearch` is required only for a public audience; it is not used to suppress an otherwise eligible authenticated Network listing.

## Audience-safe directory projection

`listPublicScholarSummaries()` produces the bounded projection consumed by the Network repository. It never returns account IDs, email, phone, WhatsApp, private biography, full publication records, or private project records.

Every projected field is checked against the Phase 2 audience matrix. Network settings can further hide designation, affiliation, country, research discovery fields, identity badges, collaboration data, and matching participation. A Network setting can make a field more restrictive but cannot override a Phase 2 private audience.

Research fields, interests, methodological expertise, and industry expertise share the `researchInterests` audience gate. Institution discovery shares the `institution` gate. Metrics share their respective metric audience gates. Collaboration uses its own Public, Network, or Private audience and the collaboration-discovery switch.

Missing metrics remain absent. The card never turns an unknown value into zero.

## Directory card

`ScholarNetworkCard` is the reusable result and preview card. It includes only allowed values:

- portrait with initials fallback and fixed dimensions;
- display name and canonical profile link;
- optional designation, affiliation, and country;
- at most three highlighted interests plus an overflow count;
- at most three available real metrics;
- optional Scopus and ORCID indicators;
- at most two collaboration-interest badges plus an overflow count;
- up to two transparent recommendation reasons;
- View Profile, optional Save, and safe new-tab actions.

The settings preview uses the same card and the same Network-audience checks.

## Search, filtering, sorting, and pagination

Search input is Unicode-normalized, lower-cased, converted to alphanumeric tokens, whitespace-normalized, and bounded to 100 characters. It is matched as plain tokens and is never interpreted as a regular expression or executable query.

Search covers only projected values: name, visible designation, visible affiliation/country, visible fields/interests/methods/industry, and permitted collaboration interests.

Facets are generated only from the same eligible, projected rows. Available filters are research field, interest, institution, country/region, designation, method, industry, collaboration availability, Scopus, ORCID, minimum h-index, and minimum publication count. Empty facets are omitted.

Sorting supports recommended, relevance, name, recently updated, h-index, publications, and citations. Missing metrics sort below known metrics. Every sort has a deterministic name and stable-ID fallback.

The UI loads results incrementally using the owner-configured 6–24 result page size. The current browser repository reads a bounded maximum of 48 summaries; production must replace this with indexed server pagination.

## Recommendations

Recommendations are intentionally simple and explainable. Scores can use visible overlap in research interests, research fields, and methods; permitted collaboration availability; and low-weight affiliation or country similarity. The card displays at most two reasons.

No recommendation uses hidden fields. A scholar can opt out of recommendation matching while remaining eligible for ordinary directory discovery. The owner can disable recommendations globally. No opaque ranking, inferred expertise, or fabricated compatibility score is used.

## Network Profile settings

The scholar workspace provides:

- public profile and Network listing availability;
- research-interest, institution, collaboration, and recommendation discovery switches;
- primary and secondary research fields;
- methodological and industry expertise;
- highlighted research interests;
- collaboration availability, interests, 280-character summary, and audience;
- optional directory-card fields;
- up to three highlighted metrics;
- live Network card preview;
- a bounded completeness indicator.

All values are normalized before persistence. Tags are stripped of markup, trimmed, deduplicated, and bounded. These settings never alter publications, metrics, or other research records.

## Saved Scholars and recently viewed

Saved Scholars is a private bookmark model keyed by the owner scholar ID and target stable scholar ID. It rejects self-save, deduplicates repeated saves, and resolves the target's current canonical slug at read time. If the target becomes ineligible or invisible, it is omitted from the resolved list.

Recently viewed uses the same stable-ID principle, excludes self, deduplicates, and retains at most eight entries. History can be cleared immediately.

Both features are local to the current browser in this MVP. Production relationships must be owner-scoped rows protected by database policies. Following is not silently aliased to saving and remains disabled.

## Navigation

Network is a platform destination, not a scholar-owned public page. The shared header therefore does not consult the viewed scholar's page visibility, label, or navigation order for Network.

- Wide desktop places Network after Projects where space permits.
- Reduced desktop places Network first and prominently in More.
- Mobile includes Network for eligible signed-in scholar members.
- The account menu includes Scholar Network and Saved Scholars.
- The dashboard Network Centre links Discover to `/network` and keeps Network Profile at `/admin/network`.

Anonymous visitors do not receive the authenticated Network navigation entry.

## Feature flags

Platform controls cover Network availability, public scholar search, Saved Scholars, recommendations, collaboration discovery, and result page size. Following and profile reporting are shown as deferred and cannot be enabled by the local UI.

In this MVP flags are browser-local. Production flags must be owner-authorized server configuration and must be enforced in APIs as well as presentation code.

## Analytics and moderation

Local analytics retain at most 100 allow-listed event records per scholar and contain only event type, optional stable scholar ID, and UTC timestamp. They do not record search text or private profile values.

No production moderation system is present. Reporting, sanctions, blocks, abuse review, and audit retention require a real owner moderation service. The legacy local connected/blocked UI is not represented as production enforcement.

## Performance boundaries and production indexes

The browser MVP uses compact precomputed summaries and bounded reads. A production database should provide cursor pagination and indexes similar to:

- unique case-insensitive index on canonical `public_slug`;
- composite eligibility index on `(status, public_enabled, network_visible, scholar_id)`;
- search index over permitted directory projection fields;
- facet indexes for country, institution, primary field, designation, and collaboration availability;
- metric sort indexes with explicit null ordering;
- unique relationship index on `(owner_scholar_id, target_scholar_id, relationship_type)`;
- owner/timestamp indexes for saved, recent, analytics, and moderation records.

Searchable projections should be rebuilt when profile values or audience settings change. Private values must never be copied into a public or Network search index.

## Required production security

A production implementation should move identity, projection, relationship, and audit data to authenticated services and enforce:

- row-level policies that return eligible directory projections only to active scholar members;
- owner-only writes for Network Profile and saved relationships;
- owner-role checks for platform flags and moderation;
- server-side self-exclusion and visibility checks;
- canonical slug uniqueness and redirect integrity;
- transaction-safe relationship deduplication;
- rate limiting, request validation, abuse controls, and security logging;
- deletion/export rules and documented retention periods;
- tests proving anonymous APIs return no directory payload.

Client-side filtering must remain a presentation layer, never the production security boundary.

## Main implementation files

- `src/lib/publicScholarRepository.ts` — identity/network settings model, normalized summary persistence, audience-safe projections, canonical slug resolution.
- `src/lib/scholarNetworkRepository.ts` — access guard, eligibility, query/filter/sort/recommendation logic, flags, saved/recent relationships, bounded analytics.
- `src/pages/public/PublicNetwork.tsx` — authenticated directory UI and URL state.
- `src/components/ScholarNetworkCard.tsx` — reusable safe card and settings preview.
- `src/pages/admin/AdminNetwork.tsx` — scholar visibility and Network Profile settings.
- `src/pages/admin/AdminNetworkCentre.tsx` — Network workspace routing.
- `src/components/PublicNav.tsx` — platform-level responsive Network navigation.
- `src/pages/admin/AdminLayout.tsx` — account-menu access.
- `src/pages/owner/OwnerScholarNetworkSettings.tsx` — local MVP platform feature controls.
- `src/context/PublicScholarContext.tsx` — recent-profile recording after canonical profile resolution.
- `src/App.tsx` — canonical static and scholar routes.
- `tests/scholarNetwork.test.mjs` — A/B/C/D eligibility, privacy, feature, relationship, and route tests.

## Recommended next phase

Build the authenticated server projection first: accounts and memberships, scholar identities, versioned audience settings, directory projections, saved relationships, cursor queries, owner flags, RLS/policy tests, and moderation audit tables. Migrate local records only through an explicit owner-approved workflow. Add Following, notifications, reporting, and blocking only after those server-side ownership and moderation guarantees exist.
