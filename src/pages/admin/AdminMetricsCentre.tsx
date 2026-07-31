import { useEffect } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { researchMetricTabs, type ResearchMetricTabKey } from "@/config/researchMetricTabs";

const validKeys = new Set(researchMetricTabs.map(tab => tab.key));

export function AdminMetricsCentre() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const requested = params.get("tab");

  useEffect(() => {
    if (requested === "academic-activity") navigate("/admin/projects", { replace: true });
    else if (requested === "research-profile") navigate("/admin/profile", { replace: true });
    else if (requested === "import") {
      const redirected = new URLSearchParams(params);
      redirected.set("tab", "citation-sync");
      redirected.set("section", redirected.get("section") || "sync");
      navigate(`${location.pathname}?${redirected.toString()}`, { replace: true });
    }
  }, [location.pathname, navigate, params, requested]);

  const activeKey: ResearchMetricTabKey = validKeys.has(requested as ResearchMetricTabKey) ? requested as ResearchMetricTabKey : "overview";
  const activeTab = researchMetricTabs.find(tab => tab.key === activeKey) ?? researchMetricTabs[0];
  const ActiveComponent = activeTab.component;
  const selectTab = (key: ResearchMetricTabKey) => { const next = new URLSearchParams(); next.set("tab", key); setParams(next); };

  return <div><div className="sticky top-0 z-20 border-b bg-background/95 px-4 py-3 backdrop-blur md:px-6"><nav aria-label="Research Metrics" className="mx-auto flex max-w-7xl gap-2 overflow-x-auto">{researchMetricTabs.map(tab => <Button key={tab.key} size="sm" variant={activeKey === tab.key ? "default" : "outline"} className="shrink-0" onClick={() => selectTab(tab.key)}>{tab.label}</Button>)}</nav></div><ActiveComponent /></div>;
}
