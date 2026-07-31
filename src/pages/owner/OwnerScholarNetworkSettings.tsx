import { useEffect, useState } from "react";
import { Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_SCHOLAR_NETWORK_FLAGS, type ScholarNetworkFeatureFlags } from "@/lib/scholarNetworkRepository";
import { readNetworkFlags, saveNetworkFlags } from "@/lib/scholarNetworkGateway";
import { useAuthentication } from "@/context/CurrentUserContext";

const CONTROLS: Array<{ key: keyof ScholarNetworkFeatureFlags; label: string; description: string }> = [
  { key: "networkEnabled", label: "Scholar Network", description: "Enable the authenticated directory and its shared navigation entry." },
  { key: "publicScholarSearchEnabled", label: "Public scholar search", description: "Reserve public-profile search independently from the authenticated Network directory." },
  { key: "savedScholarsEnabled", label: "Saved Scholars", description: "Allow private, account-scoped scholar bookmarks." },
  { key: "recommendationsEnabled", label: "Recommendations", description: "Enable transparent matching based only on visible discovery fields." },
  { key: "collaborationDiscoveryEnabled", label: "Collaboration discovery", description: "Enable collaboration filters and badges when scholars permit them." },
  { key: "followingEnabled", label: "Following", description: "Deferred until a server-backed relationship and notification model exists." },
  { key: "profileReportingEnabled", label: "Profile reporting", description: "Deferred until a real moderation queue and owner workflow exist." },
];

export function OwnerScholarNetworkSettings() {
  const authentication = useAuthentication();
  const [flags, setFlags] = useState(DEFAULT_SCHOLAR_NETWORK_FLAGS);
  const [loading, setLoading] = useState(true);
  useEffect(() => { let active = true; readNetworkFlags().then(value => { if (active) setFlags(value); }).catch(() => toast.error("Network platform settings could not be loaded.")).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);
  const setFlag = (key: keyof ScholarNetworkFeatureFlags, value: boolean | number) => setFlags(current => ({ ...current, [key]: value }));
  const save = async () => { try { const saved = await saveNetworkFlags(flags, authentication.scholarId || ""); setFlags(saved); toast.success("Scholar Network platform controls saved."); } catch (error) { toast.error(error instanceof Error ? error.message : "Network settings could not be saved."); } };
  return <div className="mx-auto max-w-5xl space-y-6 p-6"><header><div className="flex items-center gap-2 text-blue-700"><ShieldCheck className="h-5 w-5"/><span className="text-xs font-semibold uppercase tracking-wider">Platform controls</span></div><h1 className="mt-2 text-2xl font-bold">Scholar Network Management</h1><p className="mt-1 text-sm text-muted-foreground">Control platform capabilities only. Individual visibility, discovery fields and collaboration preferences remain scholar-owned.</p></header><div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100"><strong>{authentication.mode === "supabase" ? "Server-enforced controls:" : "Local development controls:"}</strong> {authentication.mode === "supabase" ? "updates require a platform-owner database policy and are shared across clients." : "these values remain in this browser and are not production authority."}</div><section className="grid gap-3 sm:grid-cols-2">{CONTROLS.map(control => { const deferred = control.key === "followingEnabled" || control.key === "profileReportingEnabled"; return <div key={control.key} className="flex items-center justify-between gap-4 rounded-xl border bg-background p-4"><div><Label>{control.label}</Label><p className="mt-1 text-xs text-muted-foreground">{control.description}</p></div><Switch checked={Boolean(flags[control.key])} disabled={loading || deferred} onCheckedChange={value => setFlag(control.key, value)}/></div>; })}</section><label className="block max-w-xs space-y-2"><Label htmlFor="network-page-size">Results per page</Label><Input id="network-page-size" type="number" min={6} max={24} value={flags.resultsPerPage} disabled={loading} onChange={event => setFlag("resultsPerPage", Number(event.target.value))}/><p className="text-xs text-muted-foreground">Allowed range: 6–24.</p></label><Button onClick={save} disabled={loading || !authentication.isPlatformOwner}><Save className="mr-2 h-4 w-4"/>Save Network Controls</Button></div>;
}
