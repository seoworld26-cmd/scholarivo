import type { ComponentType } from "react";
import { AdminCitationSync } from "@/pages/admin/AdminCitationSync";
import { MetricsOverview } from "@/pages/admin/research-metrics/MetricsOverview";
import { CitationGrowth } from "@/pages/admin/research-metrics/CitationGrowth";
import { PublicationQuality } from "@/pages/admin/research-metrics/PublicationQuality";
import { MetricSnapshots } from "@/pages/admin/research-metrics/MetricSnapshots";

export type ResearchMetricTabKey = "overview" | "citation-sync" | "citation-growth" | "publication-quality" | "snapshots";
export interface ResearchMetricTab { key: ResearchMetricTabKey; label: string; component: ComponentType; }
export const researchMetricTabs: ResearchMetricTab[] = [
  { key: "overview", label: "Overview", component: MetricsOverview },
  { key: "citation-sync", label: "Citation Sync", component: AdminCitationSync },
  { key: "citation-growth", label: "Citation Growth", component: CitationGrowth },
  { key: "publication-quality", label: "Publication Quality", component: PublicationQuality },
  { key: "snapshots", label: "Snapshots", component: MetricSnapshots },
];
