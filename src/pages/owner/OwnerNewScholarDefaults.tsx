import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { applyNewScholarDefaultsBackfill, loadNewScholarDefaults, saveNewScholarDefaults, type NewScholarDefaults } from "@/lib/newScholarDefaultsRepository";

const Toggle = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) =>
  <label className="flex items-center justify-between gap-4 rounded-lg border p-3 text-sm"><span>{label}</span><Switch checked={checked} onCheckedChange={onChange}/></label>;

export function OwnerNewScholarDefaults() {
  const [policy, setPolicy] = useState<NewScholarDefaults | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadNewScholarDefaults().then(setPolicy).catch(error => toast.error(error.message)); }, []);
  if (!policy) return <PageContainer><PageHeader title="New Scholar Defaults" subtitle="Loading canonical account provisioning policy…"/></PageContainer>;
  const patch = (value: Partial<NewScholarDefaults>) => setPolicy(current => current ? { ...current, ...value } : current);
  const save = async () => {
    setBusy(true);
    try { await saveNewScholarDefaults(policy); toast.success("New Scholar Defaults saved for future activations."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Defaults could not be saved."); }
    finally { setBusy(false); }
  };
  const backfill = async () => {
    if (!window.confirm(`Fill missing initialization records for up to ${policy.missingInitializationCount} scholars? Existing choices, identities, metrics, publications, and sync history will be preserved.`)) return;
    setBusy(true);
    try {
      const result = await applyNewScholarDefaultsBackfill();
      patch({ missingInitializationCount: 0 });
      toast.success(`${result.scholarsAffected} scholar account(s) safely reconciled.`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Safe backfill failed."); }
    finally { setBusy(false); }
  };
  return <PageContainer><PageHeader title="New Scholar Defaults" subtitle="Platform Settings / New Scholar Defaults — server-authoritative policy applied after required onboarding."/>
    <SectionCard><h2 className="font-semibold">Profile defaults</h2><p className="mt-1 text-sm text-muted-foreground">These values affect future scholar activations only. Private field-level rules remain intact.</p><div className="mt-4 grid gap-3 sm:grid-cols-2">
      <Toggle label="Enable public profile after onboarding" checked={policy.publicProfileEnabled} onChange={value => patch({ publicProfileEnabled: value })}/>
      <Toggle label="Show scholar in Scholarivo Network" checked={policy.networkVisible} onChange={value => patch({ networkVisible: value })}/>
      <Toggle label="Allow Scholarivo public search" checked={policy.allowPublicSearch} onChange={value => patch({ allowPublicSearch: value })}/>
      <Toggle label="Allow search-engine indexing" checked={policy.allowSearchEngineIndexing} onChange={value => patch({ allowSearchEngineIndexing: value })}/>
    </div><Button className="mt-4" disabled={busy} onClick={save}>Save New Scholar Defaults</Button></SectionCard>
    <SectionCard><h2 className="font-semibold">Identity requirements</h2><dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3"><div><dt>ORCID</dt><dd className="font-semibold">Required</dd></div><div><dt>Google Scholar</dt><dd className="font-semibold">Required</dd></div><div><dt>Scopus</dt><dd className="font-semibold">Optional</dd></div></dl><p className="mt-3 text-xs text-muted-foreground">These product requirements are server-enforced and are not configurable browser preferences.</p></SectionCard>
    <SectionCard><h2 className="font-semibold">ScholarSync</h2><p className="mt-1 text-sm text-muted-foreground">Each ScholarSync source becomes available after its canonical identity is linked. Google Scholar remains required for onboarding; Scopus is optional and can be connected later without developer intervention. Cooldowns remain scholar-and-source scoped under ScholarSync Control.</p><Button asChild variant="outline" className="mt-4"><Link to="/owner/scholarsync-control">Open ScholarSync Control</Link></Button></SectionCard>
    <SectionCard><h2 className="font-semibold">Publication handling</h2><p className="mt-1 text-sm text-muted-foreground">All canonical publication sources enter the same verified journal-quality resolver. Unresolved matches remain explicit; no quartile or indexing evidence is fabricated. Reviewable records are not made public automatically.</p></SectionCard>
    <SectionCard><h2 className="font-semibold">Apply Defaults to Existing Scholars</h2><p className="mt-1 text-sm text-muted-foreground">Safe mode fills missing initialization records only. It does not overwrite explicit preferences or change identities, publications, citations, ScholarSync history, or cooldown state.</p><p className="mt-3 text-sm"><strong>Accounts currently missing initialization:</strong> {policy.missingInitializationCount}</p><Button variant="outline" className="mt-4" disabled={busy || policy.missingInitializationCount === 0} onClick={backfill}>Apply Safe Fill-Missing Backfill</Button><p className="mt-2 text-xs text-muted-foreground">Deliberate bulk override is server-blocked until a separately confirmed owner workflow is implemented.</p></SectionCard>
  </PageContainer>;
}
