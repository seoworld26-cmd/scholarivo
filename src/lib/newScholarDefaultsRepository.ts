import { getSupabaseClient } from "@/lib/supabaseClient";

export interface NewScholarDefaults {
  publicProfileEnabled: boolean;
  networkVisible: boolean;
  allowPublicSearch: boolean;
  allowSearchEngineIndexing: boolean;
  identityRequirements: { orcid: "required"; googleScholar: "required"; scopus: "optional" };
  missingInitializationCount: number;
}

const client = () => {
  const value = getSupabaseClient();
  if (!value) throw new Error("New Scholar Defaults require configured Supabase.");
  return value;
};

export async function loadNewScholarDefaults(): Promise<NewScholarDefaults> {
  const { data, error } = await client().rpc("get_owner_new_scholar_defaults");
  if (error || !data) throw new Error("New Scholar Defaults could not be loaded.");
  return data as NewScholarDefaults;
}

export async function saveNewScholarDefaults(value: Pick<NewScholarDefaults,
  "publicProfileEnabled" | "networkVisible" | "allowPublicSearch" | "allowSearchEngineIndexing">) {
  const { data, error } = await client().rpc("save_owner_new_scholar_defaults", {
    p_public_profile: value.publicProfileEnabled,
    p_network_visible: value.networkVisible,
    p_public_search: value.allowPublicSearch,
    p_search_engine_indexing: value.allowSearchEngineIndexing,
  });
  if (error || !data) throw new Error("New Scholar Defaults could not be saved.");
  return data as NewScholarDefaults;
}

export async function applyNewScholarDefaultsBackfill() {
  const { data, error } = await client().rpc("apply_owner_new_scholar_defaults_to_existing", { p_override: false });
  if (error || !data) throw new Error("Missing scholar initialization could not be repaired.");
  return data as { mode: "fill_missing"; scholarsAffected: number; completedAt: string };
}
