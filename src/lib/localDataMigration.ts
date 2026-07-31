import { normalizeVisibility, type VisibilityLevel } from "@/lib/scholarVisibility";
import { validatePublicSlug } from "@/lib/publicScholarRepository";
import { getSupabaseClient, repositoryMode } from "@/lib/supabaseClient";

export const BROWSER_MIGRATION_VERSION = 1;

export interface MigrationInventoryRow {
  recordType: string;
  count: number;
  sourceStorage: string;
  destinationTable: string;
  conflicts: string[];
  duplicates: number;
  skipped: number;
  visibilityPreserved: boolean;
}

export type MigrationResolution = "keep-server" | "use-local" | "merge" | "skip";

export interface MigrationConflict {
  id: string;
  recordType: string;
  message: string;
  choices: MigrationResolution[];
}

export interface BrowserMigrationPreview {
  migrationVersion: number;
  generatedAt: string;
  sourceChecksum: string;
  publicSlug: string;
  inventory: MigrationInventoryRow[];
  conflicts: MigrationConflict[];
  blockingConflicts: string[];
  warnings: string[];
  localDataWillBeDeleted: false;
}

export interface BrowserMigrationResult {
  ok: boolean;
  resumed: boolean;
  migrationRunId?: string;
  message: string;
}

const safeJson = <T,>(storage: Storage, key: string, fallback: T): T => {
  try {
    const value = JSON.parse(storage.getItem(key) || "null");
    return value ?? fallback;
  } catch {
    return fallback;
  }
};
const array = (value: unknown): any[] => Array.isArray(value) ? value : [];
const object = (value: unknown): Record<string, any> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
const recordId = (record: Record<string, any>, index: number) =>
  String(record.id || record.publicationId || record.projectId || record.doi || `local-${index + 1}`);
const recordVisibility = (record: Record<string, any>, fallback: VisibilityLevel): VisibilityLevel =>
  normalizeVisibility(record.visibility, fallback);

async function checksum(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function collectLocalSource(storage: Storage) {
  const profile = object(safeJson(storage, "scholar_profile", {}));
  const activeIdentity = object(safeJson(storage, "scholarivo_active_public_identity_v1", {}));
  const visibility = object(activeIdentity.visibility);
  const networkSettings = object(activeIdentity.networkProfile || safeJson(storage, "network_settings", {}));
  const publications = array(safeJson(storage, "publications_list", []));
  const projects = array(safeJson(storage, "projects_list", []));
  const metrics = object(safeJson(storage, "research_metrics", {}));
  const savedKeys = Array.from({ length: storage.length }, (_, index) => storage.key(index) || "")
    .filter(key => key.startsWith("scholarivo_saved_scholars_v1:"));
  const savedScholarIds = [...new Set(savedKeys.flatMap(key =>
    array(safeJson(storage, key, [])).map(item => String(object(item).scholarId || "")).filter(Boolean),
  ))];
  const publicSlug = String(activeIdentity.publicSlug || profile.publicSlug || "muhammad-ahmad").trim().toLowerCase();
  return { profile, activeIdentity, visibility, networkSettings, publications, projects, metrics, savedScholarIds, publicSlug };
}

export async function previewBrowserMigration(
  storage: Storage = window.localStorage,
  scholarId?: string,
): Promise<BrowserMigrationPreview> {
  const source = collectLocalSource(storage);
  const blockingConflicts: string[] = [];
  const warnings: string[] = [];
  const conflicts: MigrationConflict[] = [];
  const slugValidation = validatePublicSlug(source.publicSlug);
  if (!slugValidation.valid) blockingConflicts.push(`Local public slug is invalid: ${slugValidation.reason}`);
  if (source.publicSlug !== "muhammad-ahmad") warnings.push(`The local slug is ${source.publicSlug}; migration will not create a second Muhammad Ahmad profile.`);
  if (!Object.keys(source.profile).length) blockingConflicts.push("No local scholar profile was found.");
  if (storage.getItem("scholarivo_profile_photo")) warnings.push("The browser profile-photo reference will be inventoried but not uploaded automatically.");
  if (repositoryMode === "supabase" && scholarId) {
    const client = getSupabaseClient();
    if (client) {
      const [profile, identity, visibility, network, metrics, content, slug] = await Promise.all([
        client.from("profiles").select("display_name,designation,affiliation,country,biography").eq("id", scholarId).maybeSingle(),
        client.from("scholar_public_identity").select("public_slug").eq("scholar_id", scholarId).maybeSingle(),
        client.from("scholar_visibility_settings").select("scholar_id").eq("scholar_id", scholarId).maybeSingle(),
        client.from("scholar_network_settings").select("scholar_id").eq("scholar_id", scholarId).maybeSingle(),
        client.from("scholar_metric_summaries").select("scholar_id").eq("scholar_id", scholarId).maybeSingle(),
        client.from("scholar_content_records").select("content_type,source_record_id").eq("scholar_id", scholarId),
        client.rpc("is_public_slug_available", { p_slug: source.publicSlug, p_for_scholar: scholarId }),
      ]);
      const inspectionError = [profile.error, identity.error, visibility.error, network.error, metrics.error, content.error, slug.error].find(Boolean);
      if (inspectionError) blockingConflicts.push("Server conflict inspection could not be completed under the authenticated scholar policy.");
      if (slug.data === false) blockingConflicts.push(`The public slug ${source.publicSlug} is already reserved by another scholar or slug-history record.`);
      const localName = String(source.profile.fullName || source.profile.name || source.activeIdentity.displayName || "").trim();
      const serverProfile = profile.data;
      if (serverProfile && [
        [serverProfile.display_name, localName],
        [serverProfile.designation, source.profile.designation],
        [serverProfile.affiliation, source.profile.affiliation],
        [serverProfile.country, source.profile.country],
        [serverProfile.biography, source.profile.longBio || source.profile.shortBio],
      ].some(([server, local]) => String(server || "").trim() && String(local || "").trim() && String(server).trim() !== String(local).trim())) {
        conflicts.push({ id: "profile", recordType: "Scholar profile", message: "Server and browser profile fields differ.", choices: ["keep-server", "use-local", "merge", "skip"] });
      }
      if (identity.data && String(identity.data.public_slug) !== source.publicSlug) {
        conflicts.push({ id: "identity", recordType: "Public identity", message: `Server slug ${identity.data.public_slug} differs from browser slug ${source.publicSlug}.`, choices: ["keep-server", "use-local", "skip"] });
      }
      if (visibility.data) conflicts.push({ id: "visibility", recordType: "Visibility settings", message: "Server visibility settings already exist.", choices: ["keep-server", "use-local", "skip"] });
      if (network.data) conflicts.push({ id: "network", recordType: "Network settings", message: "Server Network settings already exist.", choices: ["keep-server", "use-local", "merge", "skip"] });
      if (metrics.data) conflicts.push({ id: "metrics", recordType: "Metric summary", message: "Server metric values already exist and will not be recalculated.", choices: ["keep-server", "use-local", "skip"] });
      const localIds = new Set([
        ...source.publications.map((item, index) => `publication:${recordId(item, index)}`),
        ...source.projects.map((item, index) => `project:${recordId(item, index)}`),
        ...(Object.keys(source.metrics).length ? ["metric:research_metrics"] : []),
      ]);
      const duplicateIds = (content.data || [])
        .map(row => `${row.content_type}:${row.source_record_id}`)
        .filter(id => localIds.has(id));
      if (duplicateIds.length) conflicts.push({ id: "content", recordType: "Publications and projects", message: `${duplicateIds.length} stable record ID(s) already exist on the server.`, choices: ["keep-server", "use-local", "merge", "skip"] });
    }
  }
  const inventory: MigrationInventoryRow[] = [
    { recordType: "Scholar profile", count: Object.keys(source.profile).length ? 1 : 0, sourceStorage: "localStorage:scholar_profile", destinationTable: "profiles", conflicts: conflicts.filter(item => item.id === "profile").map(item => item.message), duplicates: 0, skipped: 0, visibilityPreserved: true },
    { recordType: "Public identity and canonical slug", count: Object.keys(source.activeIdentity).length ? 1 : 0, sourceStorage: "localStorage:scholarivo_active_public_identity_v1", destinationTable: "scholar_public_identity", conflicts: blockingConflicts.filter(item => item.includes("slug")), duplicates: 0, skipped: 0, visibilityPreserved: true },
    { recordType: "Visibility settings", count: Object.keys(source.visibility).length ? 1 : 0, sourceStorage: "localStorage:scholarivo_active_public_identity_v1.visibility", destinationTable: "scholar_visibility_settings", conflicts: [], duplicates: 0, skipped: 0, visibilityPreserved: true },
    { recordType: "Network Profile settings", count: Object.keys(source.networkSettings).length ? 1 : 0, sourceStorage: "localStorage:network_settings / active identity", destinationTable: "scholar_network_settings", conflicts: [], duplicates: 0, skipped: 0, visibilityPreserved: true },
    { recordType: "Publications", count: source.publications.length, sourceStorage: "localStorage:publications_list", destinationTable: "scholar_content_records", conflicts: conflicts.filter(item => item.id === "content").map(item => item.message), duplicates: conflicts.some(item => item.id === "content") ? 1 : 0, skipped: source.publications.filter(item => !item || typeof item !== "object").length, visibilityPreserved: true },
    { recordType: "Projects", count: source.projects.length, sourceStorage: "localStorage:projects_list", destinationTable: "scholar_content_records", conflicts: conflicts.filter(item => item.id === "content").map(item => item.message), duplicates: conflicts.some(item => item.id === "content") ? 1 : 0, skipped: source.projects.filter(item => !item || typeof item !== "object").length, visibilityPreserved: true },
    { recordType: "Metric summary", count: Object.keys(source.metrics).length ? 1 : 0, sourceStorage: "localStorage:research_metrics", destinationTable: "scholar_metric_summaries + scholar_content_records", conflicts: [], duplicates: 0, skipped: 0, visibilityPreserved: true },
    { recordType: "Saved Scholars", count: source.savedScholarIds.length, sourceStorage: "localStorage:scholarivo_saved_scholars_v1:*", destinationTable: "saved_scholars", conflicts: [], duplicates: 0, skipped: source.savedScholarIds.length, visibilityPreserved: true },
    { recordType: "Profile photo reference", count: storage.getItem("scholarivo_profile_photo") ? 1 : 0, sourceStorage: "localStorage:scholarivo_profile_photo", destinationTable: "manual Storage upload", conflicts: [], duplicates: 0, skipped: storage.getItem("scholarivo_profile_photo") ? 1 : 0, visibilityPreserved: true },
  ];
  return {
    migrationVersion: BROWSER_MIGRATION_VERSION,
    generatedAt: new Date().toISOString(),
    sourceChecksum: await checksum(source),
    publicSlug: source.publicSlug,
    inventory,
    conflicts,
    blockingConflicts,
    warnings,
    localDataWillBeDeleted: false,
  };
}

export async function applyBrowserMigration(
  scholarId: string,
  preview: BrowserMigrationPreview,
  resolutions: Record<string, MigrationResolution> = {},
  storage: Storage = window.localStorage,
): Promise<BrowserMigrationResult> {
  if (repositoryMode !== "supabase") return { ok: false, resumed: false, message: "Migration writes require a configured Supabase development project." };
  if (!scholarId) return { ok: false, resumed: false, message: "No authenticated scholar profile is available." };
  if (preview.blockingConflicts.length) return { ok: false, resumed: false, message: `Migration is blocked: ${preview.blockingConflicts.join("; ")}` };
  const unresolved = preview.conflicts.filter(conflict => !conflict.choices.includes(resolutions[conflict.id]));
  if (unresolved.length) return { ok: false, resumed: false, message: `Migration is blocked until every server conflict has an owner-selected resolution: ${unresolved.map(item => item.recordType).join(", ")}.` };
  const source = collectLocalSource(storage);
  const currentChecksum = await checksum(source);
  if (currentChecksum !== preview.sourceChecksum) return { ok: false, resumed: false, message: "Local data changed after preview. Generate a new preview before migrating." };
  const client = getSupabaseClient();
  if (!client) return { ok: false, resumed: false, message: "Supabase is unavailable." };
  const { data: existing } = await client.from("browser_migration_runs").select("id,status").eq("scholar_id", scholarId).eq("migration_version", BROWSER_MIGRATION_VERSION).eq("source_checksum", currentChecksum).maybeSingle();
  if (existing?.status === "completed") return { ok: true, resumed: true, migrationRunId: existing.id, message: "This exact browser dataset was already migrated. No duplicate writes were performed." };
  const { data: run, error: runError } = await client.from("browser_migration_runs").upsert({
    scholar_id: scholarId,
    migration_version: BROWSER_MIGRATION_VERSION,
    source_checksum: currentChecksum,
    status: "started",
    inventory_json: preview.inventory,
    conflict_json: preview.blockingConflicts,
    started_at: new Date().toISOString(),
  }, { onConflict: "scholar_id,migration_version,source_checksum" }).select("id").single();
  if (runError || !run) return { ok: false, resumed: Boolean(existing), message: "The migration audit record could not be created." };
  try {
    const writeLocal = (conflictId: string) =>
      !preview.conflicts.some(conflict => conflict.id === conflictId) ||
      resolutions[conflictId] === "use-local" ||
      resolutions[conflictId] === "merge" ||
      (conflictId === "content" && resolutions[conflictId] === "keep-server");
    const displayName = String(source.profile.fullName || source.profile.name || source.activeIdentity.displayName || "").trim();
    const profileUpdate = {
      display_name: displayName,
      designation: source.profile.designation || null,
      affiliation: source.profile.affiliation || null,
      country: source.profile.country || null,
      biography: source.profile.longBio || source.profile.shortBio || null,
      updated_at: new Date().toISOString(),
    };
    if (writeLocal("profile")) {
      let update = profileUpdate;
      if (resolutions.profile === "merge") {
        const current = await client.from("profiles").select("display_name,designation,affiliation,country,biography").eq("id", scholarId).single();
        if (current.error) throw current.error;
        update = Object.fromEntries(Object.entries(profileUpdate).map(([key, value]) => [
          key,
          key === "updated_at" || !String((current.data as Record<string, any>)[key] || "").trim()
            ? value
            : (current.data as Record<string, any>)[key],
        ])) as typeof profileUpdate;
      }
      const profileResult = await client.from("profiles").update(update).eq("id", scholarId);
      if (profileResult.error) throw profileResult.error;
    }
    if (writeLocal("identity")) {
      const identityResult = await client.from("scholar_public_identity").upsert({
        scholar_id: scholarId,
        public_slug: source.publicSlug,
        public_enabled: source.activeIdentity.visibility?.publicEnabled === true,
        network_visible: source.activeIdentity.visibility?.networkVisible === true,
        allow_public_search: source.activeIdentity.visibility?.allowPublicSearch === true,
        allow_search_engine_indexing: source.activeIdentity.visibility?.allowSearchEngineIndexing === true,
        updated_at: new Date().toISOString(),
      }, { onConflict: "scholar_id" });
      if (identityResult.error) throw identityResult.error;
    }
    if (Object.keys(source.visibility).length && writeLocal("visibility")) {
      const result = await client.from("scholar_visibility_settings").upsert({
        scholar_id: scholarId, settings_json: source.visibility, version: BROWSER_MIGRATION_VERSION, updated_at: new Date().toISOString(),
      }, { onConflict: "scholar_id" });
      if (result.error) throw result.error;
    }
    if (Object.keys(source.networkSettings).length && writeLocal("network")) {
      const collaboration = object(source.networkSettings.collaboration);
      let networkRow: Record<string, any> = {
        scholar_id: scholarId,
        allow_research_discovery: source.networkSettings.allowResearchInterestDiscovery !== false,
        allow_institution_discovery: source.networkSettings.allowInstitutionDiscovery !== false,
        allow_collaboration_discovery: source.networkSettings.allowCollaborationDiscovery === true,
        allow_recommendation_matching: source.networkSettings.allowRecommendationMatching !== false,
        primary_research_field: source.networkSettings.primaryResearchField || null,
        secondary_research_fields: array(source.networkSettings.secondaryResearchFields).map(String),
        research_interests: array(source.networkSettings.highlightedInterests).map(String),
        methods: array(source.networkSettings.methodologicalExpertise).map(String),
        industries: array(source.networkSettings.industryExpertise).map(String),
        collaboration_enabled: collaboration.available === true,
        collaboration_interests: array(collaboration.interests).map(String),
        collaboration_summary: collaboration.summary || null,
        collaboration_visibility: normalizeVisibility(collaboration.visibility, "network"),
        card_configuration: object(source.networkSettings.card),
        updated_at: new Date().toISOString(),
      };
      if (resolutions.network === "merge") {
        const current = await client.from("scholar_network_settings").select("*").eq("scholar_id", scholarId).maybeSingle();
        if (current.error) throw current.error;
        if (current.data) {
          networkRow = Object.fromEntries(Object.entries(networkRow).map(([key, value]) => {
            const serverValue = (current.data as Record<string, any>)[key];
            const serverEmpty = serverValue == null ||
              serverValue === "" ||
              (Array.isArray(serverValue) && serverValue.length === 0) ||
              (typeof serverValue === "object" && !Array.isArray(serverValue) && Object.keys(serverValue).length === 0);
            return [key, key === "updated_at" || serverEmpty ? value : serverValue];
          }));
        }
      }
      const result = await client.from("scholar_network_settings").upsert(networkRow, { onConflict: "scholar_id" });
      if (result.error) throw result.error;
    }
    const contentRows = [
      ...source.publications.filter(item => item && typeof item === "object").map((item, index) => ({
        scholar_id: scholarId, content_type: "publication", source_record_id: recordId(item, index),
        visibility: recordVisibility(item, "public"), publication_status: String(item.status || "draft").toLowerCase() === "published" ? "published" : "draft",
        payload: item, source_checksum: null,
      })),
      ...source.projects.filter(item => item && typeof item === "object").map((item, index) => ({
        scholar_id: scholarId, content_type: "project", source_record_id: recordId(item, index),
        visibility: recordVisibility(item, "public"), publication_status: String(item.status || "").toLowerCase() === "draft" ? "draft" : "published",
        payload: item, source_checksum: null,
      })),
      ...(Object.keys(source.metrics).length ? [{
        scholar_id: scholarId, content_type: "metric", source_record_id: "research_metrics",
        visibility: "public", publication_status: "published", payload: source.metrics, source_checksum: null,
      }] : []),
    ];
    if (contentRows.length && writeLocal("content")) {
      let rowsToWrite = contentRows;
      if (resolutions.content === "keep-server" || resolutions.content === "merge") {
        const existingRows = await client.from("scholar_content_records").select("content_type,source_record_id").eq("scholar_id", scholarId);
        if (existingRows.error) throw existingRows.error;
        const existingIds = new Set((existingRows.data || []).map(row => `${row.content_type}:${row.source_record_id}`));
        rowsToWrite = contentRows.filter(row => !existingIds.has(`${row.content_type}:${row.source_record_id}`));
      }
      const result = rowsToWrite.length
        ? await client.from("scholar_content_records").upsert(rowsToWrite, { onConflict: "scholar_id,content_type,source_record_id" })
        : { error: null };
      if (result.error) throw result.error;
    }
    if (writeLocal("metrics")) {
      const metricResult = await client.from("scholar_metric_summaries").upsert({
        scholar_id: scholarId,
        h_index: source.metrics.googleScholarHIndex ?? source.metrics.hIndex ?? null,
        i10_index: source.metrics.googleScholarI10Index ?? source.metrics.i10Index ?? null,
        citation_count: source.metrics.googleScholarTotalCitations ?? source.metrics.totalCitations ?? null,
        publication_count: source.publications.filter(item => String(item?.status || "").toLowerCase() === "published").length || null,
        has_scopus_profile: Boolean(source.profile.scopus),
        has_orcid_profile: Boolean(source.profile.orcid),
        metric_visibility: "public",
        updated_at: new Date().toISOString(),
      }, { onConflict: "scholar_id" });
      if (metricResult.error) throw metricResult.error;
    }
    await client.from("browser_migration_runs").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", run.id);
    await client.from("scholar_audit_log").insert({
      actor_user_id: (await client.auth.getUser()).data.user?.id,
      actor_scholar_id: scholarId,
      action: "browser_migration_completed",
      target_table: "browser_migration_runs",
      target_id: run.id,
      metadata: { migrationVersion: BROWSER_MIGRATION_VERSION, sourceChecksum: currentChecksum, conflictResolutions: resolutions },
    });
    return { ok: true, resumed: Boolean(existing), migrationRunId: run.id, message: "Migration completed. Browser-local data was preserved unchanged." };
  } catch (error) {
    await client.from("browser_migration_runs").update({ status: "failed", conflict_json: [{ message: error instanceof Error ? error.message : "Unknown migration failure" }] }).eq("id", run.id);
    return { ok: false, resumed: Boolean(existing), migrationRunId: run.id, message: "Migration stopped safely. Server rows can be retried; browser-local data was not deleted." };
  }
}
