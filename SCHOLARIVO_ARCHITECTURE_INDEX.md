# Scholarivo Architecture Index

Last updated: 25 July 2026

| Phase | Title | Status | Implementation date | Architecture record | Principal routes | Principal persistence | Security model | Migration / validation | Known limitations | Next dependency |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Multi-scholar public URL architecture | Complete locally | July 2026 | Public route implementation and repository tests | `/:publicSlug`, scholar subroutes | Browser-local scholar registry and stable IDs | Reserved slugs and route-first access gates | Route regression tests pass | No production redirects or SEO deployment | Phase 2 audience enforcement |
| 2 | Visibility and audience architecture | Complete locally | July 2026 | Visibility implementation and tests | Public scholar routes, owner visibility settings | Browser-local nested visibility matrix | Public, Network, Private; most-restrictive nested rule | Visibility regression tests pass | Live PostgreSQL enforcement pending | Phase 3 Network |
| 3 | Scholar Network | Complete local-browser MVP | July 2026 | `SCHOLAR_NETWORK_ARCHITECTURE.md` | `/network`, canonical scholar profiles | Browser-local directory, saved and recent relationships | Active-member gate, safe projection, bounded local query | Network regression tests pass | Not a production multi-user backend by itself | Phase 3.5 backend |
| 3.5 | Supabase multi-user and RLS foundation | Applied to staging; broader validation pending | 23 July 2026 | `SUPABASE_MULTI_USER_AND_RLS_ARCHITECTURE.md` | Auth routes, `/network`, `/owner/data-migration`, scholar routes | 12 PostgreSQL tables, two Storage buckets, browser migration inventory | Supabase Auth, owner-scoped RLS, bounded RPCs, private Storage | `202607230001_phase_3_5_multi_user_foundation.sql` applied; static tests pass | Full Auth/RLS/Storage matrix remains unverified | Phase 3.5B staging activation |
| 3.5B | Supabase staging activation and core cutover | **BLOCKED — repair applied; authenticated validation pending** | 25 July 2026 repair | `SUPABASE_STAGING_VALIDATION_REPORT.md` | Existing auth routes, `/network`, owner and scholar routes | Connected non-production Supabase staging plus local-development adapter | Existing RLS retained; idempotent provisioning; bounded owner/public and Network RPCs | `202607250001_phase_3_5b_scholar_provisioning_and_network_fix.sql` applied; linked DB lint and local tests pass | Sarah/Muhammad credentials unavailable for isolated authenticated validation | Complete two-session and anonymous critical matrix |
| 4 | Production and SEO architecture | Not started | — | To be created after entry criteria pass | Production canonical routes | Production Supabase and hosting | Production RLS plus SEO/privacy controls | Prohibited until Phase 3.5B passes | DNS, domain, SEO, payment, following and messaging are out of scope | Phase 3.5B staging validation |

## Current invariants

- Muhammad Ahmad’s canonical slug is `muhammad-ahmad`.
- The Network directory route is `/network`.
- Public, Network, and Private remain the canonical audience levels.
- Platform-owner status does not grant another scholar’s Private audience.
- Network membership and Network listing visibility are different controls.
- Saved Scholars is a private stable-ID relationship.
- Recently Viewed remains browser-local by default.
- Dataset Centre and journal-quality IndexedDB stores remain outside the Supabase migration.
- Phase 4 and production deployment remain blocked until the Phase 3.5B report records live passes.
