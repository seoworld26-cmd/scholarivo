import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { AdminSettings } from "@/pages/admin/AdminSettings";
import { AdminTheme } from "@/pages/admin/AdminTheme";

export function AdminAccountCentre() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "appearance" ? "appearance" : "account";
  return <div><div className="border-b bg-background px-4 py-3 md:px-6"><div className="mx-auto flex max-w-7xl gap-2"><Button size="sm" variant={tab === "account" ? "default" : "outline"} onClick={() => setParams({ tab: "account" })}>Account</Button><Button size="sm" variant={tab === "appearance" ? "default" : "outline"} onClick={() => setParams({ tab: "appearance" })}>Appearance & Visibility</Button></div></div>{tab === "appearance" ? <AdminTheme /> : <AdminSettings />}</div>;
}
