import { useState } from "react";
import { useScholarData } from "@/context/ScholarDataContext";
import { StatCard } from "@/components/StatCard";
import { ShareModal } from "@/components/ShareModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TrendingUp, BarChart2, Share2, Download, Sparkles, Info } from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";

export function PublicTimeline() {
  const { researchMetrics, citationGrowthGS, impactSnapshots } = useScholarData();
  const [shareOpen, setShareOpen] = useState(false);

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 box-border">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Impact Timeline</h1>
        <p className="text-muted-foreground mt-2">Research citation growth and impact snapshots over time</p>
      </div>

      {/* Current metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-10">
        <StatCard label="Current Citations" value={researchMetrics.totalCitations} icon={<TrendingUp className="h-4 w-4" />} description="All-time total" accent delay={0} />
        <StatCard label="h-index" value={researchMetrics.hIndex} icon={<BarChart2 className="h-4 w-4" />} description="Hirsch index" delay={50} />
        <StatCard label="i10-index" value={researchMetrics.i10Index} icon={<BarChart2 className="h-4 w-4" />} description="Papers with ≥10 citations" delay={100} />
      </div>

      {/* Citation growth chart */}
      <div className="glass-card rounded-xl p-6 mb-8">
        <div className="mb-6">
          <h2 className="text-xl font-bold">Citation Growth by Year</h2>
          <p className="text-sm text-muted-foreground mt-1">Showing cumulative citation growth over time</p>
        </div>
        <div className="h-72">
          {citationGrowthGS.length === 0 ? (
            <div className="h-full flex items-center justify-center border border-dashed rounded-lg">
              <p className="text-muted-foreground text-sm">No citation data available.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={citationGrowthGS} margin={{ top: 10, right: 10, bottom: 0, left: -10 }}>
                <defs>
                  <linearGradient id="citationGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "0.5rem" }} />
                <Area type="monotone" dataKey="citations" stroke="var(--color-primary)" strokeWidth={2} fill="url(#citationGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="flex items-start gap-2 mt-4 rounded-lg bg-muted/50 border border-border p-3">
          <Info className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
          <p className="text-xs text-muted-foreground">
            Citation data can be updated manually in MVP. Future versions may support assisted imports from open sources such as OpenAlex, while Scopus, Web of Science, or Google Scholar automation may require API access, institutional permission, or third-party services.
          </p>
        </div>
      </div>

      {/* Saved snapshots */}
      <div>
        <h2 className="text-xl font-bold mb-4">Saved Snapshots</h2>
        {impactSnapshots.length === 0 ? (
          <div className="text-center py-12 border border-dashed rounded-xl">
            <p className="text-muted-foreground text-sm">No citation snapshots saved yet.</p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-6">
            {impactSnapshots.map((snap) => (
              <div key={snap.id} className="glass-card rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold">Snapshot · {snap.date}</h3>
                    <p className="text-xs text-muted-foreground">Source: {snap.source}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs">{snap.source}</Badge>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="text-center">
                    <p className="text-2xl font-bold text-primary">{snap.totalCitations}</p>
                    <p className="text-xs text-muted-foreground">Citations</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold">{snap.hIndex}</p>
                    <p className="text-xs text-muted-foreground">h-index</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold">{snap.i10Index}</p>
                    <p className="text-xs text-muted-foreground">i10-index</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="gap-1 text-xs h-7" onClick={() => setShareOpen(true)}>
                    <Share2 className="h-3 w-3" /> Share
                  </Button>
                  <Button size="sm" variant="ghost" className="gap-1 text-xs h-7">
                    <Download className="h-3 w-3" /> Download
                  </Button>
                  <Button size="sm" variant="ghost" className="gap-1 text-xs h-7">
                    <Sparkles className="h-3 w-3 text-primary" /> AI
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} title="Share Citation Snapshot" type="citation" />
    </div>
  );
}
