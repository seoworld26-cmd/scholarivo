import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { loadOwnerScholarSyncSettings, restartOwnerScholarSyncCooldown, saveOwnerScholarSyncSettings, unlockOwnerScholarSync, type OwnerScholarSyncSettings, type OwnerScholarSyncSource } from "@/lib/ownerScholarSyncRepository";

const format = (value?: string | null) => value ? new Date(value).toLocaleString() : "Not scheduled";

export function OwnerScholarSyncSettings() {
  const [settings, setSettings] = useState<OwnerScholarSyncSettings | null>(null);
  const [hours, setHours] = useState("72");
  const [query, setQuery] = useState("");
  const [selectedSourceKey, setSelectedSourceKey] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { loadOwnerScholarSyncSettings().then(value => { setSettings(value); setHours(String(value.cooldownHours)); }).catch(error => toast.error(error.message)); }, []);
  if (!settings) return <PageContainer><PageHeader title="ScholarSync Control" subtitle="Platform Owner-only cooldown policy and scholar controls."/><SectionCard><p className="text-sm text-muted-foreground">Loading owner-only ScholarSync policy…</p></SectionCard></PageContainer>;
  const parsedHours = Number(hours);
  const invalid = !Number.isInteger(parsedHours) || parsedHours < 0 || parsedHours > 8760;
  const save = async () => {
    if (invalid) return toast.error("Cooldown hours must be a whole number from 0 to 8760.");
    if (!settings.cooldownEnabled && !window.confirm("Disable ScholarSync cooldown protection globally? Scholars will be able to perform repeated syncs.")) return;
    setSaving(true);
    try {
      await saveOwnerScholarSyncSettings(settings.cooldownEnabled, parsedHours);
      setSettings(current => current ? { ...current, cooldownHours: parsedHours } : current);
      toast.success("ScholarSync cooldown policy saved.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Settings could not be saved."); }
    finally { setSaving(false); }
  };
  const unlock = async (source: OwnerScholarSyncSource) => {
    if (!window.confirm(`Unlock this scholar's ${source.provider === "scopus" ? "Scopus" : "Google Scholar"} sync now?`)) return;
    try {
      await unlockOwnerScholarSync(source.scholarId,source.provider);
      setSettings(current => current ? { ...current, sources: current.sources.map(row => row.scholarId === source.scholarId && row.provider === source.provider ? { ...row, nextSyncAt: null } : row) } : current);
      toast.success("ScholarSync cooldown cleared for this scholar and source only.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Scholar could not be unlocked."); }
  };
  const restart = async (source: OwnerScholarSyncSource) => {
    if (!window.confirm(`Restart this scholar's ${source.provider === "scopus" ? "Scopus" : "Google Scholar"} cooldown using the configured ${settings.cooldownHours}-hour policy?`)) return;
    try {
      const result = await restartOwnerScholarSyncCooldown(source.scholarId,source.provider);
      setSettings(current => current ? { ...current, sources: current.sources.map(row => row.scholarId === source.scholarId && row.provider === source.provider ? { ...row, nextSyncAt: result.nextSyncAt || null } : row) } : current);
      toast.success(result.nextSyncAt ? "ScholarSync cooldown restarted." : "Global policy currently leaves this scholar unlocked.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Cooldown could not be restarted."); }
  };
  const filtered = settings.sources.filter(row => `${row.displayName} ${row.externalId} ${row.provider}`.toLowerCase().includes(query.trim().toLowerCase()));
  const keyOf = (row: OwnerScholarSyncSource) => `${row.scholarId}:${row.provider}`;
  const selected = settings.sources.find(row => keyOf(row) === selectedSourceKey);
  return <PageContainer><PageHeader title="ScholarSync Control" subtitle="Platform Owner-only cooldown policy and individual scholar controls."/><div className="space-y-4">
    <SectionCard><h2 className="font-semibold">ScholarSync cooldown</h2><p className="mt-1 text-sm text-muted-foreground">Server-enforced policy for authenticated scholar SyncLens sessions. Zero hours is supported for controlled development testing.</p><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"><span>ScholarSync cooldown enabled</span><Switch checked={settings.cooldownEnabled} onCheckedChange={value => setSettings(current => current ? { ...current, cooldownEnabled: value } : current)} /></label><label className="space-y-1 text-sm font-medium"><span>Cooldown hours</span><Input type="number" min={0} max={8760} step={1} value={hours} onChange={event => setHours(event.target.value)} aria-invalid={invalid}/></label></div><Button className="mt-4" onClick={save} disabled={invalid || saving}>{saving ? "Saving…" : "Save ScholarSync Policy"}</Button></SectionCard>
    <SectionCard><h2 className="font-semibold">Development override</h2><p className="mt-1 text-sm">Status: <strong>{settings.developmentOverrideActive ? "Active" : "Inactive"}</strong></p><p className="mt-1 text-xs text-muted-foreground">This reflects the protected ScholarSync Edge Function environment flag without exposing configuration values or secrets.</p></SectionCard>
    <SectionCard><h2 className="font-semibold">Connected scholar sources</h2><p className="mt-1 text-sm text-muted-foreground">Unlocking or restarting changes only the selected scholar and source cooldown. Metrics, publications, identities and sync history are retained.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><Input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by scholar, provider or external ID"/><select className="rounded-md border bg-white px-3 py-2 text-sm" value={selectedSourceKey} onChange={event => setSelectedSourceKey(event.target.value)}><option value="">Select a scholar source</option>{filtered.map(row => <option key={keyOf(row)} value={keyOf(row)}>{row.displayName} · {row.provider === "scopus" ? "Scopus" : "Google Scholar"} · {row.externalId}</option>)}</select></div>{selected && <div className="mt-4 rounded-lg border p-4"><p className="font-semibold">{selected.displayName} · {selected.provider === "scopus" ? "Scopus" : "Google Scholar"}</p><div className="mt-2 grid gap-3 text-sm sm:grid-cols-2"><p><span className="text-muted-foreground">Last successful sync:</span><br/>{format(selected.lastSyncedAt)}</p><p><span className="text-muted-foreground">Next available sync:</span><br/>{format(selected.nextSyncAt)}</p></div><div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" disabled={!selected.nextSyncAt} onClick={() => unlock(selected)}>Unlock Source</Button><Button variant="outline" onClick={() => restart(selected)}>Lock / Restart Source Cooldown</Button></div></div>}<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[840px] text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="p-2">Scholar</th><th className="p-2">Source</th><th className="p-2">External ID</th><th className="p-2">Last successful sync</th><th className="p-2">Next available</th><th className="p-2 text-right">Actions</th></tr></thead><tbody>{filtered.map(row => <tr key={keyOf(row)} className="border-b"><td className="p-2 font-medium">{row.displayName}</td><td className="p-2">{row.provider === "scopus" ? "Scopus" : "Google Scholar"}</td><td className="p-2 font-mono text-xs">{row.externalId}</td><td className="p-2">{format(row.lastSyncedAt)}</td><td className="p-2">{format(row.nextSyncAt)}</td><td className="p-2 text-right"><div className="flex justify-end gap-2"><Button variant="outline" size="sm" disabled={!row.nextSyncAt} onClick={() => unlock(row)}>Unlock</Button><Button variant="outline" size="sm" onClick={() => restart(row)}>Restart</Button></div></td></tr>)}</tbody></table>{filtered.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No connected ScholarSync sources match this search.</p>}</div></SectionCard>
  </div></PageContainer>;
}
