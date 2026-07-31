import { useState } from "react";
import { Database, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthentication } from "@/context/CurrentUserContext";
import { applyBrowserMigration, previewBrowserMigration, type BrowserMigrationPreview, type MigrationResolution } from "@/lib/localDataMigration";

export function OwnerBrowserMigration() {
  const authentication = useAuthentication();
  const [preview, setPreview] = useState<BrowserMigrationPreview>();
  const [confirmation, setConfirmation] = useState("");
  const [status, setStatus] = useState("");
  const [resolutions, setResolutions] = useState<Record<string, MigrationResolution>>({});
  const [busy, setBusy] = useState(false);
  const inspect = async () => {
    setBusy(true); setStatus("");
    setPreview(await previewBrowserMigration(window.localStorage, authentication.scholarId || undefined));
    setResolutions({});
    setBusy(false);
  };
  const apply = async () => {
    if (!preview || confirmation !== "MIGRATE PRESERVE LOCAL") return;
    setBusy(true);
    const result = await applyBrowserMigration(authentication.scholarId || "", preview, resolutions);
    setStatus(result.message);
    setBusy(false);
  };
  return <div className="mx-auto max-w-6xl space-y-6 p-6"><header><div className="flex items-center gap-2 text-blue-700"><Database className="h-5 w-5"/><span className="text-xs font-semibold uppercase tracking-wider">Controlled migration</span></div><h1 className="mt-2 text-2xl font-bold">Browser Data Migration</h1><p className="mt-1 text-sm text-muted-foreground">Preview browser-owned records before an idempotent Supabase migration. This workflow never deletes local data.</p></header>
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><ShieldCheck className="mr-2 inline h-4 w-4"/><strong>Owner confirmation required.</strong> Conflicts block writes. Existing server rows are never silently overwritten by a different source checksum.</div>
    <Button onClick={inspect} disabled={busy}>{busy ? "Inspecting…" : "Generate Migration Preview"}</Button>
    {preview && <><section className="overflow-x-auto rounded-xl border bg-background"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-muted/50"><tr>{["Record type","Count","Source","Destination","Conflicts","Duplicates","Skipped","Visibility"].map(label => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}</tr></thead><tbody>{preview.inventory.map(row => <tr key={row.recordType} className="border-t"><td className="px-4 py-3 font-medium">{row.recordType}</td><td className="px-4 py-3">{row.count}</td><td className="px-4 py-3 font-mono text-xs">{row.sourceStorage}</td><td className="px-4 py-3 font-mono text-xs">{row.destinationTable}</td><td className="px-4 py-3">{row.conflicts.join("; ") || "None"}</td><td className="px-4 py-3">{row.duplicates}</td><td className="px-4 py-3">{row.skipped}</td><td className="px-4 py-3">{row.visibilityPreserved ? "Preserved" : "Review"}</td></tr>)}</tbody></table></section>
      <div className="grid gap-4 rounded-xl border bg-background p-4 md:grid-cols-2"><div><p className="text-sm"><strong>Canonical slug:</strong> {preview.publicSlug}</p><p className="mt-1 text-sm"><strong>Checksum:</strong> <span className="font-mono text-xs">{preview.sourceChecksum}</span></p><p className="mt-1 text-sm"><strong>Local deletion:</strong> Never</p></div><div>{preview.blockingConflicts.length ? <><strong className="text-destructive">Blocking conflicts</strong><ul className="mt-1 list-disc pl-5 text-sm">{preview.blockingConflicts.map(item => <li key={item}>{item}</li>)}</ul></> : <p className="text-sm font-medium text-emerald-700">No blocking conflicts detected.</p>}{preview.warnings.map(item => <p key={item} className="mt-1 text-xs text-amber-700">{item}</p>)}</div></div>
      {preview.conflicts.length > 0 && <section className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4"><h2 className="font-semibold text-amber-950">Owner conflict decisions</h2><p className="text-sm text-amber-900">No server value is overwritten until you choose a resolution for every conflict. “Merge” fills only empty server fields or adds records with new stable IDs.</p>{preview.conflicts.map(conflict => <label key={conflict.id} className="grid gap-2 rounded-lg bg-white/70 p-3 text-sm md:grid-cols-[1fr_220px]"><span><strong>{conflict.recordType}</strong><span className="mt-1 block text-muted-foreground">{conflict.message}</span></span><select className="min-h-10 rounded-md border bg-background px-3" value={resolutions[conflict.id] || ""} onChange={event => setResolutions(current => ({ ...current, [conflict.id]: event.target.value as MigrationResolution }))}><option value="">Choose resolution…</option>{conflict.choices.map(choice => <option key={choice} value={choice}>{choice === "keep-server" ? "Keep server" : choice === "use-local" ? "Use browser-local" : choice === "merge" ? "Merge safely" : "Skip"}</option>)}</select></label>)}</section>}
      <label className="block max-w-lg space-y-2 text-sm"><span className="font-medium">Type MIGRATE PRESERVE LOCAL to approve this exact checksum</span><input className="min-h-10 w-full rounded-md border bg-background px-3" value={confirmation} onChange={event => setConfirmation(event.target.value)}/></label>
      <Button onClick={apply} disabled={busy || confirmation !== "MIGRATE PRESERVE LOCAL" || preview.blockingConflicts.length > 0 || preview.conflicts.some(conflict => !conflict.choices.includes(resolutions[conflict.id])) || authentication.mode !== "supabase"}>Apply Approved Migration</Button></>}
    {authentication.mode !== "supabase" && <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">Preview is available locally. Apply is disabled until a Supabase development project and authenticated scholar profile are configured.</p>}
    {status && <p role="status" className="rounded-lg border bg-background p-4 text-sm">{status}</p>}
  </div>;
}
