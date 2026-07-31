# Scholarivo Profile and Share Feature Audit

Audit date: 21 July 2026  
Audit scope: Scholarivo public-profile implementations, profile previews, Share Milestone, Share Studio, publication announcement sharing, related routes, archived files, data sources, and available history evidence.

## Audit constraints and evidence

This was a diagnosis and location audit. No source file, route, component, stored profile value, localStorage entry, IndexedDB database, or archived file was modified, restored, moved, or deleted.

The project root inspected was:

`/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo`

The current source tree, route declaration file, project backup ZIP, documentation, and relevant component imports were inspected. The workspace is not a Git working tree: there is no `.git` directory or worktree pointer in the Scholarivo project. Consequently, Git commit hashes cannot be recovered from this project copy. The Git History section records this limitation precisely rather than inventing hashes.

## 1. Current active public profile

| Item | Finding |
|---|---|
| Route | `/profile` |
| Component | `PublicProfile` |
| File | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/pages/public/PublicProfile.tsx` |
| Route declaration | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/App.tsx` |
| Status | Active and public |
| Navigation | `PublicNav` maps `Profile` to `/profile` |

`PublicProfile` is the current authoritative public scholar-profile renderer. It includes a navy-gradient hero, profile photo or fallback icon, scholar name, professional title, institution, country, biography, research interests, research-identity links, research-impact metrics, featured publications, projects, awards, and contact actions.

### Current data sources

The component reads current runtime data through `useScholarData()` from:

`/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/context/ScholarDataContext.tsx`

The relevant persisted data is:

| Data | Current source |
|---|---|
| Name, title, institution, country, biography, interests, identity and social fields | `scholar_profile` in localStorage |
| Research metrics | `research_metrics` in localStorage |
| Citation growth | `citation_growth_gs` in localStorage |
| Projects | `projects_list` in localStorage |
| Awards | `awards_list` in localStorage |
| Publications | Active-profile namespaced localStorage key, with legacy `publications_list` fallback |
| Portrait | `scholarivo_profile_photo` in localStorage |
| Platform design | `scholarivo_platform_settings` through `PlatformDesignContext` |

The publication storage behavior is implemented in:

`/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/lib/scholarPublicationRepository.ts`

There is no separate public-profile copy of publications and no IndexedDB publication object store used by this component.

### Current field compatibility

| Field | Current `PublicProfile` status |
|---|---|
| Portrait | Supported through `scholarivo_profile_photo` |
| Name | Supported |
| Academic title | Supported through `designation` |
| Institution | Supported through `affiliation` |
| Country | Supported |
| Biography | Supported through `shortBio` and `longBio` |
| Research interests | Supported through `researchAreas` |
| Google Scholar | Supported |
| ORCID | Supported |
| Scopus | Supported |
| Web of Science | Supported |
| LinkedIn | Supported |
| Email | Supported |
| WhatsApp | Supported |
| Facebook | Present in the data model but not rendered by `PublicProfile` |
| Metrics | Supported |
| Projects | Supported |
| Publications | Supported |
| Awards | Supported |
| Hero `View Publications` CTA | Not present; a later Featured Publications section links to `/publications` |
| Hero `Explore Projects` CTA | Not present; a later Projects section links to `/projects` |
| Hero `Contact` CTA | Not present in the hero; the Contact section links to `/contact` |

## 2. Older dark public profile

The exact earlier dark public-profile implementation was found in the project backup archive:

| Item | Finding |
|---|---|
| Archive | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/Scholarivo Backup.zip` |
| Internal file | `project/src/pages/public/PublicHome.tsx` |
| Component | `PublicHome` |
| Archived route | `/` |
| Archive date | 4 July 2026 |
| Current import status | Not imported from the archive |
| Current route status | Not routed |
| Current-tree status | Removed or overwritten as a current source implementation; retained only in the ZIP |

This archived implementation matches the requested older design. It contains:

- A dark navy-gradient hero.
- Scholar portrait on the left.
- Scholar name, designation, institution, country, and biography.
- Research-interest tags.
- A `Research Identity` group containing Google Scholar, ORCID, Scopus, and Web of Science.
- A `Contact and Social` group containing LinkedIn, email, Facebook, WhatsApp, and X.
- `View Publications`, `Explore Projects`, and `Contact` calls to action.
- A Research Impact section immediately below the hero.
- Citation chart presentation controls.

### Older dark profile data compatibility

The archived `PublicHome` does not use the current `ScholarDataContext`. It imports:

- `scholarProfile`
- `researchMetrics`
- `citationGrowthByYear`

directly from the archived `project/src/data/mockData.ts`.

It reads only two runtime localStorage values:

- `scholarivo_profile_photo` for the portrait.
- `scholarivo_citation_chart_style` for chart presentation.

It also contains hard-coded quartile-distribution values and hard-coded featured-publication content. Therefore:

- Its links and CTA navigation were functional in the archived application.
- Its profile and metric values were demo/build-time values, not the current owner-browser profile.
- It would not safely display the current scholar data if restored unchanged.
- It would need conversion to `ScholarDataContext`, current publication selectors, current profile media, and current Platform Design settings before reuse.

## 3. Older light profile preview

No standalone file or exported component named `ProfilePreview`, `PublicWebsitePreview`, `WebsitePreview`, or `PublicPreview` exists in the current source tree.

The relevant older light-style preview is an inline conditional section within `AdminProfile`:

| Item | Finding |
|---|---|
| UI name | `Public Profile Quick View` |
| Parent component | `AdminProfile` |
| File | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/pages/admin/AdminProfile.tsx` |
| Approximate source location | Begins at the `VIEW PUBLIC PROFILE QUICK VIEW POPUP` block near line 1433 |
| Route | `/admin/profile` |
| Status | Active, admin-only, conditionally rendered in a modal |
| Data | Current `ScholarDataContext`, current photo, publications, metrics, projects, and research interests |

This preview combines a navy profile header with light statistics, publication-quality, project, coverage, and research-field cards. It is related visually to the older dark profile but is not the same component and is not a public route.

Its `Open Public Page` button currently links to `/`, near line 1608. That route now opens the marketing homepage, not the active `/profile` page. This is a stale route reference and explains part of the apparent profile-design disconnect.

### Current marketing-page preview

The current root component also contains a separate hard-coded light marketing/browser preview:

| Item | Finding |
|---|---|
| Component | `PublicHome` |
| File | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/pages/public/PublicHome.tsx` |
| Route | `/` |
| Status | Active and public |
| Data | Hard-coded Elena Fischer demonstration data |

This is a product-marketing illustration, not a live scholar-profile implementation. It includes a compact dark profile strip within a light browser/dashboard mockup.

## 4. Profile-related route map

All relevant current route declarations are in:

`/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/App.tsx`

| Route | Component or behavior | Status | Public/admin | Notes |
|---|---|---|---|---|
| `/` | `PublicHome` | Active | Public | Marketing homepage with hard-coded Elena Fischer preview |
| `/profile` | `PublicProfile` | Active | Public | Current live public scholar profile |
| `/metrics` | `PublicResearch` | Active | Public | Public research metrics |
| `/research` | Redirect to `/metrics` | Active redirect | Public | Legacy alias |
| `/publications` | `PublicPublications` | Active | Public | Includes publication Announce action |
| `/projects` | `PublicProjects` | Active | Public | Project listing used by profile links |
| `/awards` | `PublicAwards` | Active | Public | Uses generic `ShareModal` |
| `/contact` | `PublicContact` | Active | Public | Profile contact destination |
| `/admin/profile` | `AdminProfile` | Active | Admin | Profile editor and Public Profile Quick View |
| `/admin/links` | Redirect to `/admin/profile` | Active redirect | Admin | `AdminLinks` component itself is orphaned |
| `/admin/share-studio` | `AdminShareStudio` | Active | Admin | Current Share Studio |
| `/admin/publications` | `AdminPublications` | Active | Admin | Includes publication Announce action |
| `/admin/awards` | `AdminAwards` | Active | Admin | Uses generic `ShareModal` |
| `/admin/timeline` | Redirect to `/admin/dashboard` | Active redirect | Admin | `AdminTimeline` implementation is orphaned |
| `/admin/theme` | Redirect to `/admin/account?tab=appearance` | Active redirect | Admin | `AdminTheme` remains active through `AdminAccountCentre` |
| `/:username/sris` | `ResearchIntelligence` | Active | Public | Dynamic Research Intelligence route, not a general profile route |
| `/:username/sris/:metric` | `ResearchIntelligence` | Active | Public | Dynamic metric route |
| `/public-profile` | No route | Absent | — | Not declared |
| `/home` | No route | Absent | — | Not declared |
| `/preview` | No route | Absent | — | Not declared |
| `/website-preview` | No route | Absent | — | Not declared |
| `/share-studio` | No route | Absent | — | Only `/admin/share-studio` exists |
| `/achievements` | No route | Absent | — | Not declared |

There is no username-based general public-profile route. The only username-based routes are the Research Intelligence routes.

### Archived route replacement

The archived 4 July application routed `/` to the old dark `PublicHome`. In the current application:

- `/` routes to the newer marketing `PublicHome`.
- `/profile` routes to the current data-backed `PublicProfile`.

The earlier root profile was therefore overwritten at the route/file level by the marketing homepage, with a later profile implementation introduced under `/profile`.

## 5. Share Milestone and Share Studio files and routes

### Generic Share Milestone modal

| Item | Finding |
|---|---|
| Component | `ShareModal` |
| File | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/components/ShareModal.tsx` |
| Default title | `Share Milestone` |
| Direct route | None; rendered by parent pages |
| Active parents | `AdminShareStudio`, `AdminAwards`, `PublicAwards` |
| Orphaned parent | `AdminTimeline` |

The current modal still includes vertical and horizontal formats, LinkedIn, Facebook, Download, Copy Link, and an AI-generation preview.

The archived version is in:

`/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/Scholarivo Backup.zip!/project/src/components/ShareModal.tsx`

The archived card used hard-coded `Dr. James`, 387 citations, h-index 11, i10-index 14, and `Powered by AASS`. The current card was updated to use live `ScholarDataContext` name and metrics, but it still does not use achievement-specific data.

### Share Studio page

| Item | Finding |
|---|---|
| Component | `AdminShareStudio` |
| File | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/pages/admin/AdminShareStudio.tsx` |
| Route | `/admin/share-studio` |
| Status | Active and listed in scholar navigation |

Its Achievement, Publication, Project, Award, Citation Snapshot, and Custom galleries are hard-coded preview cards. The page's `Quick Share` button opens `ShareModal`.

The archived Share Studio is in:

`/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/Scholarivo Backup.zip!/project/src/pages/admin/AdminShareStudio.tsx`

### Publication announcement sharing

| Item | Finding |
|---|---|
| Component | `PublicationShareCardModal` |
| File | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/components/PublicationShareCardModal.tsx` |
| Active routes | `/publications`, `/admin/publications` |
| Parent components | `PublicPublications`, `AdminPublications` |
| Status | Active |

This is a separate sharing implementation from the generic milestone modal. It receives actual publication data and the live scholar name.

### Other related sharing implementations

| Component | File | Status |
|---|---|---|
| `MetricSnapshots` | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/pages/admin/research-metrics/MetricSnapshots.tsx` | Active under `/admin/metrics?tab=snapshots` |
| `ShareIntelligenceResult` | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/components/research-intelligence/ShareIntelligenceResult.tsx` | Orphaned; not imported |
| `TopPercentResultPanel` sharing UI | `/Users/ahmad/Library/CloudStorage/OneDrive-Personal/AI Projects/Scholarivo/src/components/research-intelligence/TopPercentResultPanel.tsx` | Active within Research Intelligence, but partly placeholder |

No current or archived exact strings were found for `Share Your Achievement` or `Choose a format to download or share`.

## 6. Sharing-button status

### Generic `ShareModal`

| Action | Rendered | Behavior | Assessment |
|---|---|---|---|
| LinkedIn | Yes | Opens `https://www.linkedin.com/sharing/share-offsite/` using `window.location.href` | Technically functional, but shares the current route rather than a canonical public-profile URL |
| Facebook | Yes | Opens `https://www.facebook.com/sharer/sharer.php` using `window.location.href` | Technically functional, with the same contextual-URL limitation |
| Download | Yes | Uses `html-to-image` `toPng`, creates an anchor, and downloads vertical or horizontal PNG | Functional; `html-to-image@1.11.13` is installed |
| Copy Link | Yes | Copies `window.location.href`; provides a manual-copy fallback | Functional, but may copy `/admin/share-studio` or `/awards` rather than `/profile` |
| Share Milestone | Yes | `Quick Share` opens the modal | Functional modal launch |
| Share Award | Yes in award pages | Opens `ShareModal` with title/type | Mislinked data behavior: `type` is ignored and the card remains a generic citation milestone |
| Share Citation Snapshot | Present only in orphaned `AdminTimeline` | Would open `ShareModal` | Route no longer reaches the parent component; `type` is ignored |

`ShareModal` declares `type` and `data` props but does not consume them. All callers receive the same citation-oriented card. It uses live scholar name and metrics, but no portrait image, award data, publication data, project data, achievement data, or canonical public-profile URL.

### `AdminShareStudio` gallery buttons

| Action | Status |
|---|---|
| Quick Share | Functional; opens `ShareModal` |
| Preview Download | Visual only; no `onClick` handler |
| Preview AI Generate | Visual only; no `onClick` handler |
| Preview Copy Link | Removed in current source; archived button existed but had no handler |

The Share Studio gallery's titles and values are hard-coded examples, including `387 Citations`, `Q1 Publication`, `ESG Integration`, and `Best Researcher 2023`.

### `PublicationShareCardModal`

| Action | Rendered | Behavior | Assessment |
|---|---|---|---|
| Announce | Yes in admin and public publication cards, subject to design visibility | Opens the publication share modal | Functional |
| Download Vertical | Yes | Exports a 1080 × 1920 PNG through `html-to-image` | Functional |
| Download Horizontal | Yes | Exports a 1200 × 630 PNG through `html-to-image` | Functional |
| LinkedIn | Yes | Opens LinkedIn using DOI URL when available, otherwise current page URL | Functional |
| Facebook | Yes | Opens Facebook using DOI URL when available, otherwise current page URL | Functional |
| Copy Link | No | Explicitly removed | Unavailable |
| Generate with AI | Yes | Opens configuration modal; final Generate only shows informational toast | Placeholder; no AI service |

### `MetricSnapshots`

The active `Share milestone` button copies a short text summary of the number of selected profile snapshots. It does not create a visual card or share a public URL.

### Research Intelligence sharing

`ShareIntelligenceResult` is orphaned. If restored unchanged:

- Copy Link would construct a route with hard-coded username `ahmad`.
- The passed `scholarProfileUrl` is ignored.
- LinkedIn opens a real sharing URL.
- Download PDF calls `window.print()`.
- Copy Image only displays a success toast and does not copy image data.

The active `TopPercentResultPanel` provides Copy Verified Link and a Share Studio-style modal. Its Save Image and LinkedIn actions only display success toasts; they do not export an image or open LinkedIn.

### External/API dependencies

- `html-to-image@1.11.13` is installed, so the implemented PNG exports have their required package.
- Clipboard operations depend on browser clipboard permissions and secure-context behavior.
- LinkedIn and Facebook actions depend on popups not being blocked.
- No AI image-generation backend is connected.
- No external publishing action was executed during this audit.

## 7. Git history and commit hashes

The Scholarivo project copy is not a Git repository. Running a read-only Git status/history command returns:

```text
fatal: not a git repository (or any of the parent directories): .git
```

No `.git` directory or worktree pointer exists in the project or its relevant parent directory. Therefore:

- No profile-change commit hash is available.
- No sharing-feature commit hash is available.
- Deleted or renamed files cannot be proven through Git history from this copy.
- `git log --all`, `git log -S"RESEARCH IDENTITY" --all`, `git log -S"Share Milestone" --all`, and related history searches cannot return commits here.
- No commit hash has been fabricated in this report.

### Available non-Git chronology

| Evidence | Date/time | Interpretation |
|---|---|---|
| `Scholarivo Backup.zip` | Created/modified 4 July 2026 at 14:21 +08:00 | Contains old dark `PublicHome`, old ShareModal, old Share Studio, and archived App routes |
| Current `PublicHome.tsx` | Modified 6 July 2026 at 12:15 +08:00 | Current marketing homepage replaced the archived full-profile implementation at `/` |
| Current `PublicProfile.tsx` | Created 21 July 2026 at 09:47 +08:00; modified 09:57 +08:00 | New current public-profile component |
| Current `App.tsx` | Modified 21 July 2026 at 09:55 +08:00 | Current `/profile` route wiring |

This chronology is an inference from archive and filesystem timestamps, not Git commit history. To obtain exact commit hashes, the original Git clone, remote repository, or a copy containing `.git` metadata is required.

## 8. Active, inactive, orphaned, overwritten, and deleted components

| Component/implementation | File | Classification | Notes |
|---|---|---|---|
| `PublicProfile` | `src/pages/public/PublicProfile.tsx` | Active | Authoritative `/profile` implementation |
| Current `PublicHome` | `src/pages/public/PublicHome.tsx` | Active | Marketing page at `/`; not a live profile |
| Archived dark `PublicHome` | `Scholarivo Backup.zip!/project/src/pages/public/PublicHome.tsx` | Deleted/overwritten from current source; archived | Former full profile at `/` |
| `AdminProfile` editor | `src/pages/admin/AdminProfile.tsx` | Active | Authoritative admin profile editor |
| `AdminProfile` Public Profile Quick View | Inline in `AdminProfile.tsx` | Active | Data-backed light preview with stale `/` public-page link |
| `AdminLinks` | `src/pages/admin/AdminLinks.tsx` | Orphaned | Not imported; `/admin/links` redirects to `/admin/profile` |
| `AdminTheme` | `src/pages/admin/AdminTheme.tsx` | Active through a renamed route | Rendered through `AdminAccountCentre` at `/admin/account?tab=appearance`; direct `/admin/theme` redirects |
| `AdminTimeline` | `src/pages/admin/AdminTimeline.tsx` | Orphaned | Not imported; `/admin/timeline` redirects to dashboard |
| `ShareModal` | `src/components/ShareModal.tsx` | Active reusable component | Used by Share Studio and award pages; generic data behavior |
| `AdminShareStudio` | `src/pages/admin/AdminShareStudio.tsx` | Active | Route `/admin/share-studio`; gallery previews mostly visual |
| `PublicationShareCardModal` | `src/components/PublicationShareCardModal.tsx` | Active reusable component | Used by public and admin Publications |
| `ShareIntelligenceResult` | `src/components/research-intelligence/ShareIntelligenceResult.tsx` | Orphaned | Exported but not imported |
| `TopPercentResultPanel` share modal | `src/components/research-intelligence/TopPercentResultPanel.tsx` | Active but incomplete | Copy link works; image and LinkedIn buttons are toast-only |
| Archived `ShareModal` | `Scholarivo Backup.zip!/project/src/components/ShareModal.tsx` | Archived obsolete version | Hard-coded Dr. James and metrics |
| Archived `AdminShareStudio` | `Scholarivo Backup.zip!/project/src/pages/admin/AdminShareStudio.tsx` | Archived obsolete version | Hard-coded previews; buttons lacked handlers |

No other current source files named `PublicProfile`, `ScholarProfile`, `ProfilePreview`, `PublicWebsite`, `WebsitePreview`, `ScholarHero`, `ProfileHero`, or `AcademicProfile` were found.

## 9. Data-source compatibility of older and duplicate implementations

| Implementation | Profile data | Metrics | Publications/projects | Portrait | Compatibility |
|---|---|---|---|---|---|
| Current `PublicProfile` | Current `ScholarDataContext` | Current context | Current context/current publication repository | `scholarivo_profile_photo` | Compatible and authoritative |
| Archived dark `PublicHome` | Direct archived `mockData` import | Direct archived `mockData` import | Featured publication content and quality values partly hard-coded | `scholarivo_profile_photo` | Incompatible without migration |
| Current marketing `PublicHome` preview | Hard-coded Elena Fischer | Hard-coded | Hard-coded | Inline SVG avatar | Demonstration only |
| Admin Public Profile Quick View | Current `ScholarDataContext` | Current context | Current publications/projects | Current profile media | Data-compatible, but public destination is stale |
| Current `ShareModal` | Live name from context | Live total citations/h-index/i10 | Does not use publication, award, project, or achievement data | Initials only | Partially compatible; generic only |
| Archived `ShareModal` | Hard-coded Dr. James | Hard-coded 387/11/14 | None | Text in avatar circle | Obsolete demo data |
| Current Share Studio gallery | None | Hard-coded card text | Hard-coded examples | None | Demo previews only |
| `PublicationShareCardModal` | Live scholar name | Publication citations when supplied | Actual selected publication | Initials only | Compatible for publication announcements |
| `ShareIntelligenceResult` | Scholar name prop | Metric prop | None | None | Orphaned; hard-coded username and ignored profile URL |
| `TopPercentResultPanel` sharing | Current scholar/match data | Current dataset match | None | None | Data-aware, but export/social actions incomplete |

### Platform Settings compatibility

Platform Settings contains controls for one current profile renderer:

- Hero layout: `current`, `photo-left`, `photo-right`, or `centred`.
- Photo shape and position.
- Visibility of biography, interests, identity links, social links, contact, CV, metrics, and charts.
- Card appearance and section order.
- General light, dark, or system appearance.

It does not contain a selector that switches between the archived dark component and the current `PublicProfile`. The `current` hero-layout value is a layout option inside the current renderer, not a profile-version identifier.

## 10. Safe restoration options

### Option A: Restore the earlier profile as the default

Restore the archived dark design concept as the primary public profile.

Required safeguards:

- Reimplement it against `ScholarDataContext`; do not restore the archived file unchanged.
- Replace hard-coded metrics, quartile counts, and featured publications with current selectors.
- Integrate current Platform Design settings and accessibility behavior.
- Decide whether the public profile belongs at `/` or `/profile` before changing routes.
- Preserve the current marketing homepage if it remains required.

Risks:

- Restoring archived source unchanged would expose demo data.
- Moving the profile back to `/` would displace the marketing homepage.
- Existing links and share URLs could become inconsistent.
- It could bypass current publication and profile ownership rules.

### Option B: Keep both as selectable profile themes

Retain `PublicProfile` and build the archived visual treatment as a second data-backed renderer selected through Platform Settings.

Required safeguards:

- Store one canonical profile-theme identifier.
- Use the same data selectors and canonical public URL for both renderers.
- Define how every visibility and layout setting applies to both themes.
- Test accessibility, mobile layout, empty data, and sharing in each theme.

Risks:

- Two renderers can drift in field support and bug fixes.
- Platform Settings becomes more complex.
- Every profile and sharing change requires duplicate regression coverage.

### Option C: Merge the best earlier features into the current profile

Keep `PublicProfile` as the single authoritative renderer and selectively restore:

- Branded research-identity icons.
- Facebook and fuller contact/social coverage.
- Optional hero CTAs for Publications, Projects, and Contact.
- Stronger portrait presentation.
- Optional Research Impact placement immediately below the hero.
- A canonical public-profile URL used by every share component.

Risks:

- The profile could become visually dense if all options are enabled.
- Old visual code must be translated into current design tokens rather than copied.
- Settings defaults and responsive layouts need focused testing.

## 11. Recommended next step

Option C is the safest next step.

Keep `PublicProfile` as the sole authoritative data-backed public profile and prepare a focused implementation specification for the missing older features. The first corrections in that future implementation should be:

1. Define one canonical public-profile URL helper, currently `/profile` for this local application.
2. Update the Admin Public Profile Quick View destination from `/` to the canonical public-profile URL.
3. Make `ShareModal` consume its declared `type` and `data` props or replace them with explicit typed card models.
4. Ensure LinkedIn, Facebook, and Copy Link use the canonical public URL rather than whichever admin or public route happens to open the modal.
5. Add Facebook and the desired branded identity/social icons to `PublicProfile` under existing visibility controls.
6. Convert desired archived hero CTAs and impact layout into current Platform Design options.
7. Keep the archived ZIP untouched as historical evidence until the original Git repository is recovered.

This approach preserves current profile data, publication ownership, profile settings, and route stability while recovering the strongest earlier presentation and sharing features without reintroducing mock-data architecture.
