import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useScholarData } from "@/context/ScholarDataContext";
import { Plus, Edit, Trash2, Save, Upload, Images, ChevronUp, ChevronDown } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type GalleryItem = any;
const CATEGORY_OPTS = ["Award Ceremony", "Conference", "Supervision", "Collaboration", "Innovation", "Workshop", "Other"];

export function AdminGallery() {
  const { toast } = useToast();
  const { galleryItems: items, setGalleryItems: setItems } = useScholarData();
  const [editItem, setEditItem] = useState<Partial<GalleryItem> & { id?: number } | null>(null);
  const [isNew, setIsNew] = useState(false);

  const openNew = () => {
    setIsNew(true);
    setEditItem({ id: Date.now(), title: "", category: "Conference", description: "", date: "", showOnHomepage: true, displayOrder: 999 });
  };

  const save = () => {
    if (!editItem) return;
    if (isNew) setItems([...items, editItem as GalleryItem]);
    else setItems(items.map((i) => (i.id === editItem.id ? (editItem as GalleryItem) : i)));
    setEditItem(null);
    toast({ title: isNew ? "Gallery item added" : "Gallery item updated" });
  };

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Gallery</h1>
          <p className="text-muted-foreground mt-0.5">Manage photos and moments for your public gallery</p>
        </div>
        <Button onClick={openNew} className="gap-2"><Plus className="h-4 w-4" /> Add Gallery Item</Button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((item, idx) => (
          <div key={item.id} className="glass-card rounded-xl p-5 space-y-3">
            <div className="w-full h-32 rounded-lg bg-muted/40 border border-dashed border-border flex items-center justify-center">
              <Images className="h-8 w-8 text-muted-foreground/50" />
            </div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-sm">{item.title}</h3>
                <p className="text-xs text-muted-foreground">{item.date}</p>
              </div>
              <Badge variant="secondary" className="text-xs shrink-0">{item.category}</Badge>
            </div>
            <p className="text-xs text-muted-foreground line-clamp-2">{item.description}</p>
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="outline" className="gap-1 text-xs h-7" onClick={() => { setIsNew(false); setEditItem({ ...item }); }}>
                <Edit className="h-3 w-3" /> Edit
              </Button>
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" disabled={idx === 0}><ChevronUp className="h-3 w-3" /></Button>
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" disabled={idx === items.length - 1}><ChevronDown className="h-3 w-3" /></Button>
              <Button size="sm" variant="ghost" className="gap-1 text-xs h-7 text-destructive" onClick={() => { setItems(items.filter((i) => i.id !== item.id)); toast({ title: "Deleted", variant: "destructive" }); }}>
                <Trash2 className="h-3 w-3" /> Delete
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!editItem} onOpenChange={() => setEditItem(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{isNew ? "Add Gallery Item" : "Edit Gallery Item"}</DialogTitle></DialogHeader>
          {editItem && (
            <div className="space-y-4">
              <div className="space-y-2"><Label>Title *</Label><Input value={editItem.title || ""} onChange={(e) => setEditItem({ ...editItem, title: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Category</Label>
                  <Select value={editItem.category || ""} onValueChange={(v) => setEditItem({ ...editItem, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{CATEGORY_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label>Date</Label><Input type="date" value={editItem.date || ""} onChange={(e) => setEditItem({ ...editItem, date: e.target.value })} /></div>
              </div>
              <div className="space-y-2"><Label>Description</Label><Textarea value={editItem.description || ""} onChange={(e) => setEditItem({ ...editItem, description: e.target.value })} rows={3} /></div>
              <div className="space-y-2">
                <Label>Image</Label>
                <div className="border-2 border-dashed border-border rounded-lg p-4 text-center text-sm text-muted-foreground cursor-pointer hover:bg-muted/40">
                  <Upload className="h-5 w-5 mx-auto mb-1" /> Upload image (coming soon)
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label className="text-sm">Show on Homepage</Label>
                <Switch checked={editItem.showOnHomepage || false} onCheckedChange={(v) => setEditItem({ ...editItem, showOnHomepage: v })} />
              </div>
              <Button onClick={save} className="w-full gap-2"><Save className="h-4 w-4" /> {isNew ? "Add Item" : "Save"}</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
