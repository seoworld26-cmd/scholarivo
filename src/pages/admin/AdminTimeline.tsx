import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useScholarData } from "@/context/ScholarDataContext";
import { Eye, Share2, Download, Sparkles, Camera, Info, Upload, Trash2 } from "lucide-react";
import { ShareModal } from "@/components/ShareModal";
import { AIPlaceholderModal } from "@/components/AIPlaceholderModal";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";

export function AdminTimeline() {
  const { impactSnapshots: snapshots, setImpactSnapshots: setSnapshots } = useScholarData();
  const [addOpen, setAddOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  // Form State
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [source, setSource] = useState("Google Scholar");
  const [citations, setCitations] = useState("");
  const [hIndex, setHIndex] = useState("");
  const [i10Index, setI10Index] = useState("");

  const handleSave = () => {
    const newSnap = {
      id: Date.now().toString(),
      date,
      source,
      totalCitations: parseInt(citations) || 0,
      hIndex: parseInt(hIndex) || 0,
      i10Index: parseInt(i10Index) || 0,
      citationsByYear: [
        { year: 2023, citations: Math.round((parseInt(citations) || 0) * 0.7) },
        { year: 2024, citations: Math.round((parseInt(citations) || 0) * 0.85) },
        { year: 2025, citations: parseInt(citations) || 0 }
      ]
    };
    setSnapshots([newSnap, ...snapshots]);
    setAddOpen(false);
    // Reset form
    setCitations("");
    setHIndex("");
    setI10Index("");
  };

  const handleDelete = (id: string) => {
    setSnapshots(snapshots.filter((s) => s.id !== id));
  };

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Impact Timeline</h1>
          <p className="text-muted-foreground mt-0.5">Track your citation growth over time</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setAiOpen(true)} className="gap-2">
            <Sparkles className="h-4 w-4 text-primary" /> Generate Impact Statement
          </Button>
          <Button onClick={() => setAddOpen(true)} className="gap-2">
            <Camera className="h-4 w-4" /> Create Snapshot
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg bg-blue-50 border border-blue-200 p-3">
        <Info className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
        <p className="text-xs text-blue-700">
          Daily automatic snapshot and Google Scholar auto-sync will be added later. This may require third-party services or API access. For now, add snapshots manually.
        </p>
      </div>

      {snapshots.length === 0 ? (
        <div className="text-center py-12 border border-dashed rounded-xl">
          <p className="text-muted-foreground text-sm">No citation snapshots saved yet. Click "Create Snapshot" to add one.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {snapshots.map((snap) => (
            <div key={snap.id} className="glass-card rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold">Snapshot · {snap.date}</h3>
                  <p className="text-xs text-muted-foreground">Source: {snap.source}</p>
                </div>
                <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(snap.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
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

              <div className="h-32">
                {snap.citationsByYear && snap.citationsByYear.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={snap.citationsByYear} margin={{ top: 0, right: 0, bottom: 0, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="year" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "12px" }} />
                      <Bar dataKey="citations" fill="var(--color-primary)" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center border border-dashed rounded-lg">
                    <p className="text-xs text-muted-foreground">No year chart data</p>
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="gap-1 text-xs h-7"><Eye className="h-3 w-3" /> View</Button>
                <Button size="sm" variant="ghost" className="gap-1 text-xs h-7" onClick={() => setShareOpen(true)}><Share2 className="h-3 w-3" /> Share</Button>
                <Button size="sm" variant="ghost" className="gap-1 text-xs h-7"><Download className="h-3 w-3" /> Download</Button>
                <Button size="sm" variant="ghost" className="gap-1 text-xs h-7"><Sparkles className="h-3 w-3 text-primary" /> AI</Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add snapshot dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Camera className="h-5 w-5 text-primary" /> Add Citation Snapshot</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Snapshot Date</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Source</Label>
                <Select value={source} onValueChange={setSource}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Google Scholar">Google Scholar</SelectItem>
                    <SelectItem value="Scopus">Scopus</SelectItem>
                    <SelectItem value="WoS">Web of Science</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Total Citations</Label>
                <Input type="number" placeholder="387" value={citations} onChange={(e) => setCitations(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>h-index</Label>
                <Input type="number" placeholder="11" value={hIndex} onChange={(e) => setHIndex(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>i10-index</Label>
                <Input type="number" placeholder="14" value={i10Index} onChange={(e) => setI10Index(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Snapshot Image (Optional)</Label>
              <div className="border-2 border-dashed border-border rounded-lg p-4 text-center text-sm text-muted-foreground cursor-pointer hover:bg-muted/40">
                <Upload className="h-5 w-5 mx-auto mb-1" /> Upload screenshot (coming soon)
              </div>
            </div>
            <Button className="w-full gap-2" onClick={handleSave}><Camera className="h-4 w-4" /> Save Snapshot</Button>
          </div>
        </DialogContent>
      </Dialog>

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} title="Share Citation Snapshot" type="citation" />
      <AIPlaceholderModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        title="Generate Research Impact Statement"
        inputLabel="Current Metrics"
        inputText={`Total Citations: ${snapshots[0]?.totalCitations || 0}, h-index: ${snapshots[0]?.hIndex || 0}, i10-index: ${snapshots[0]?.i10Index || 0}`}
        presets={["Professional", "Concise", "Detailed", "Academic", "Engaging"]}
        infoMessage="AI integration will be connected in a future premium version."
      />
    </div>
  );
}
