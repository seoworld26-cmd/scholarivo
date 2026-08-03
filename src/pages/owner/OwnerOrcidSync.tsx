import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageContainer, PageHeader, SectionCard } from "@/components/layout/PagePrimitives";
import { useAuthentication } from "@/context/CurrentUserContext";
import { listOwnerOrcidAccounts, syncAllOwnerOrcidAccounts, syncOwnerOrcidAccount, type OwnerOrcidAccount, type OwnerOrcidBatchSummary } from "@/lib/orcidOwnerSyncRepository";

const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString() : "Never";

export function OwnerOrcidSync() {
  const authentication = useAuthentication();
  const [accounts, setAccounts] = useState<OwnerOrcidAccount[]>([]);
  const [summary, setSummary] = useState<OwnerOrcidBatchSummary | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (authentication.mode !== "supabase") return;
    setError("");
    try { setAccounts(await listOwnerOrcidAccounts()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Connected ORCID accounts could not be loaded."); }
  }, [authentication.mode]);
  useEffect(() => { void load(); }, [load]);
  const run = async (scholarId?: string) => {
    setBusy(scholarId || "all"); setError("");
    try {
      setSummary(scholarId ? await syncOwnerOrcidAccount(scholarId) : await syncAllOwnerOrcidAccounts());
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ORCID synchronization failed."); }
    finally { setBusy(""); }
  };

  return <PageContainer>
    <PageHeader title="ORCID Synchronization" subtitle="Initiate server-side synchronization for connected researchers. ORCID records and credentials never pass through this browser." action={<Button disabled={Boolean(busy) || authentication.mode !== "supabase"} onClick={() => void run()}><RefreshCw className={`mr-2 h-4 w-4 ${busy === "all" ? "animate-spin" : ""}`}/>Sync all connected ORCID accounts</Button>}/>
    {authentication.mode !== "supabase" && <SectionCard><p className="text-sm text-muted-foreground">Connect the Supabase development environment to use owner ORCID synchronization. Local prototype mode does not fabricate accounts or process ORCID records.</p></SectionCard>}
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
    {summary && <SectionCard><div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-700"/><h2 className="font-semibold">Latest batch result</h2></div><div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">{[
      ["Accounts selected", summary.accountsSelected], ["Accounts processed", summary.accountsProcessed],
      ["Accounts updated", summary.accountsUpdated], ["New publications", summary.newPublicationsAdded],
      ["Existing matched", summary.existingPublicationsMatched], ["Requiring review", summary.publicationsRequiringReview],
      ["Failed accounts", summary.failedAccounts], ["Duration", `${dateLabel(summary.startedAt)} – ${dateLabel(summary.completedAt)}`],
    ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-words font-semibold">{value}</p></div>)}</div></SectionCard>}
    <SectionCard><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="text-left text-muted-foreground"><th className="p-2">Researcher</th><th className="p-2">ORCID iD</th><th className="p-2">Status</th><th className="p-2">Last attempt</th><th className="p-2">Last success</th><th className="p-2">Next eligible sync</th><th className="p-2">Action</th></tr></thead><tbody>{accounts.map(account => <tr className="border-t" key={account.scholarId}><td className="p-2 font-medium">{account.displayName}</td><td className="p-2 font-mono text-xs">{account.orcidId}</td><td className="p-2"><Badge variant="outline">{account.syncStatus}</Badge>{account.syncError && <p className="mt-1 text-xs text-rose-700">Synchronization needs attention</p>}</td><td className="p-2">{dateLabel(account.lastSyncAt)}</td><td className="p-2">{dateLabel(account.lastSuccessAt)}</td><td className="p-2">{dateLabel(account.nextSyncAt)}</td><td className="p-2"><Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => void run(account.scholarId)}><RefreshCw className={`mr-2 h-4 w-4 ${busy === account.scholarId ? "animate-spin" : ""}`}/>Sync ORCID now</Button></td></tr>)}{authentication.mode === "supabase" && accounts.length === 0 && <tr><td colSpan={7} className="border-t p-6 text-center text-muted-foreground">No connected ORCID accounts were found.</td></tr>}</tbody></table></div></SectionCard>
  </PageContainer>;
}
