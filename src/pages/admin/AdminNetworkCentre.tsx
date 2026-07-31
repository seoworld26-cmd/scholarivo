import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { AdminCollaborations } from "@/pages/admin/AdminCollaborations";
import { AdminNetwork } from "@/pages/admin/AdminNetwork";

const tabs = [["connected", "Connected Scholars"], ["requests", "Requests"], ["discover", "Discover"], ["settings", "Network Profile"]] as const;

export function AdminNetworkCentre() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const active = tabs.some(([value]) => value === requested) ? requested! : "connected";
  return <div><div className="border-b bg-background px-4 py-3 md:px-6"><div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto">{tabs.map(([value, label]) => value === "discover" ? <Button key={value} asChild size="sm" variant="outline"><Link to="/network">Discover</Link></Button> : <Button key={value} size="sm" variant={active === value ? "default" : "outline"} onClick={() => setParams({ tab: value })}>{label}</Button>)}</div></div>{active === "requests" ? <AdminCollaborations /> : <AdminNetwork />}</div>;
}
