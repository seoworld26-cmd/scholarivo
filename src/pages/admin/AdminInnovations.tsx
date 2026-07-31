import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { innovations as initialInnovations } from "@/data/mockData";
import { Plus, Edit, Trash2, Save, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type Innovation = typeof initialInnovations[0];
const STAGE_OPTS = ["Concept", "Prototype", "Beta", "Launched", "On Hold"];
const LAUNCH_OPTS = ["Planned", "In Development", "Beta Testing", "Launched", "Discontinued"];

export function AdminInnovations() {
  const { toast } = useToast();
  const [items, setItems] = useState(initialInnovations);
  const [editItem, setEditItem] = useState<Partial<Innovation> & { id?: number } | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [tagInput, setTagInput] = useState("");

  const openNew = () => {
    setIsNew(true);
    setEditItem({ id: Date.now(), name: "", purpose: "", problemSolved: "", stage: "Concept", description: "", demoLink: "", launchStatus: "Planned", tags: [], showOnHomepage: true, displayOrder: 999 });
  };

  const save = () => {
    if (!editItem) return;
    if (isNew) setItems([...items, editItem as Innovation]);
    else setItems(items.map((i) => (i.id === editItem.id ? (editItem as Innovation) : i)));
    setEditItem(null);
    toast({ title: isNew ? "Innovation added" : "Innovation updated" });
  };

  const addTag = () => {
    if (!tagInput.trim() || !editItem) return;
    setEditItem({ ...editItem, tags: [...(editItem.tags || []), tagInput.trim()] });
    setTagInput("");
  };

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Innovations</h1>
          <p className="text-muted-foreground mt-0.5">Manage your research tools and innovations</p>
        </div>
        <Button onClick={openNew} className="gap-2"><Plus className="h-4 w-4" /> Add Innovation</Button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {items.map((item) => (
          <div key={item.id} className="glass-card rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{item.name}</h3>
                <p className="text-sm text-muted-foreground">{item.purpose}</p>
              </div>
              <div className="flex gap-1">
                <Badge variant="secondary" className="text-xs shrink-0">{item.stage}</Badge>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{item.description}</p>
            <div className="flex flex-wrap gap-1">
              {item.tags.map((t) => <Badge key={t} variant="outline" className="text-xs">{t}</Badge>)}
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="gap-1 text-xs h-7" onClick={() => { setIsNew(false); setEditItem({ ...item }); }}>
                <Edit className="h-3 w-3" /> Edit
              </Button>
              <Button size="sm" variant="ghost" className="gap-1 text-xs h-7 text-destructive" onClick={() => { setItems(items.filter((i) => i.id !== item.id)); toast({ title: "Deleted", variant: "destructive" }); }}>
                <Trash2 className="h-3 w-3" /> Delete
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!editItem} onOpenChange={() => setEditItem(null)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{isNew ? "Add Innovation" : "Edit Innovation"}</DialogTitle></DialogHeader>
          {editItem && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2 col-span-2"><Label>Tool / Innovation Name *</Label><Input value={editItem.name || ""} onChange={(e) => setEditItem({ ...editItem, name: e.target.value })} /></div>
                <div className="space-y-2"><Label>Stage</Label>
                  <Select value={editItem.stage || ""} onValueChange={(v) => setEditItem({ ...editItem, stage: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{STAGE_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label>Launch Status</Label>
                  <Select value={editItem.launchStatus || ""} onValueChange={(v) => setEditItem({ ...editItem, launchStatus: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{LAUNCH_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2"><Label>Purpose</Label><Input value={editItem.purpose || ""} onChange={(e) => setEditItem({ ...editItem, purpose: e.target.value })} /></div>
              <div className="space-y-2"><Label>Problem Solved</Label><Textarea value={editItem.problemSolved || ""} onChange={(e) => setEditItem({ ...editItem, problemSolved: e.target.value })} rows={2} /></div>
              <div className="space-y-2"><Label>Description</Label><Textarea value={editItem.description || ""} onChange={(e) => setEditItem({ ...editItem, description: e.target.value })} rows={4} /></div>
              <div className="space-y-2"><Label>Demo Link</Label><Input value={editItem.demoLink || ""} onChange={(e) => setEditItem({ ...editItem, demoLink: e.target.value })} placeholder="https://..." /></div>
              <div className="space-y-2">
                <Label>Screenshots</Label>
                <div className="border-2 border-dashed border-border rounded-lg p-4 text-center text-sm text-muted-foreground cursor-pointer hover:bg-muted/40">
                  <Upload className="h-5 w-5 mx-auto mb-1" /> Upload screenshots (coming soon)
                </div>
              </div>
              <div className="space-y-2">
                <Label>Tags</Label>
                <div className="flex flex-wrap gap-1 mb-2">
                  {(editItem.tags || []).map((tag) => (
                    <Badge key={tag} variant="secondary" className="gap-1 text-xs">{tag}
                      <button onClick={() => setEditItem({ ...editItem, tags: (editItem.tags || []).filter((t) => t !== tag) })}>×</button>
                    </Badge>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder="Add tag..." onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }} />
                  <Button variant="outline" size="sm" onClick={addTag}>Add</Button>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label className="text-sm">Show on Homepage</Label>
                <Switch checked={editItem.showOnHomepage || false} onCheckedChange={(v) => setEditItem({ ...editItem, showOnHomepage: v })} />
              </div>
              <Button onClick={save} className="w-full gap-2"><Save className="h-4 w-4" /> {isNew ? "Add" : "Save"}</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
