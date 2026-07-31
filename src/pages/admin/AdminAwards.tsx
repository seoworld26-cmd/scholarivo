import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Edit, Trash2, Save, Trophy, Share2, Upload } from "lucide-react";
import { ShareModal } from "@/components/ShareModal";
import { useToast } from "@/hooks/use-toast";
import { useScholarData } from "@/context/ScholarDataContext";

type Award = any;

export function AdminAwards() {
  const { toast } = useToast();
  const { awards, setAwards } = useScholarData();
  const [editAward, setEditAward] = useState<Partial<Award> & { id?: number } | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [shareAward, setShareAward] = useState<Award | null>(null);

  const openNew = () => {
    setIsNew(true);
    setEditAward({ id: Date.now(), title: "", institution: "", awardDate: "", year: new Date().getFullYear(), description: "", showOnHomepage: true });
  };

  const save = () => {
    if (!editAward) return;
    if (isNew) setAwards([...awards, editAward as Award]);
    else setAwards(awards.map((a) => (a.id === editAward.id ? (editAward as Award) : a)));
    setEditAward(null);
    toast({ title: isNew ? "Award added" : "Award updated" });
  };

  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Awards & Recognition</h1>
          <p className="text-muted-foreground mt-0.5">Manage your academic honors</p>
        </div>
        <Button onClick={openNew} className="gap-2"><Plus className="h-4 w-4" /> Add Award</Button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {awards.map((award) => (
          <div key={award.id} className="glass-card rounded-xl p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#fcf8ee] dark:bg-[#2c2415] border border-[#e8d2a7] dark:border-[#524125] flex items-center justify-center shrink-0">
                <Trophy className="h-5 w-5 text-[#b89047] dark:text-[#dcae5f]" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-sm">{award.title}</h3>
                <p className="text-xs text-primary">{award.institution}</p>
                <p className="text-xs text-muted-foreground">{award.year}</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{award.description}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="gap-1 text-xs h-7" onClick={() => { setIsNew(false); setEditAward({ ...award }); }}>
                <Edit className="h-3 w-3" /> Edit
              </Button>
              <Button size="sm" variant="ghost" className="gap-1 text-xs h-7" onClick={() => setShareAward(award)}>
                <Share2 className="h-3 w-3" /> Share
              </Button>
              <Button size="sm" variant="ghost" className="gap-1 text-xs h-7 text-destructive" onClick={() => { setAwards(awards.filter((a) => a.id !== award.id)); toast({ title: "Deleted", variant: "destructive" }); }}>
                <Trash2 className="h-3 w-3" /> Delete
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!editAward} onOpenChange={() => setEditAward(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{isNew ? "Add Award" : "Edit Award"}</DialogTitle></DialogHeader>
          {editAward && (
            <div className="space-y-4">
              <div className="space-y-2"><Label>Award Title *</Label><Input value={editAward.title || ""} onChange={(e) => setEditAward({ ...editAward, title: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2 col-span-2"><Label>Institution</Label><Input value={editAward.institution || ""} onChange={(e) => setEditAward({ ...editAward, institution: e.target.value })} /></div>
                <div className="space-y-2"><Label>Year</Label><Input type="number" value={editAward.year || ""} onChange={(e) => setEditAward({ ...editAward, year: Number(e.target.value) })} /></div>
                <div className="space-y-2"><Label>Award Date</Label><Input type="date" value={editAward.awardDate || ""} onChange={(e) => setEditAward({ ...editAward, awardDate: e.target.value })} /></div>
              </div>
              <div className="space-y-2"><Label>Description</Label><Textarea value={editAward.description || ""} onChange={(e) => setEditAward({ ...editAward, description: e.target.value })} rows={3} /></div>
              <div className="space-y-2">
                <Label>Certificate Image</Label>
                <div className="border-2 border-dashed border-border rounded-lg p-4 text-center text-sm text-muted-foreground cursor-pointer hover:bg-muted/40">
                  <Upload className="h-5 w-5 mx-auto mb-1" /> Upload certificate (coming soon)
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label className="text-sm">Show on Homepage</Label>
                <Switch checked={editAward.showOnHomepage || false} onCheckedChange={(v) => setEditAward({ ...editAward, showOnHomepage: v })} />
              </div>
              <Button onClick={save} className="w-full gap-2"><Save className="h-4 w-4" /> {isNew ? "Add Award" : "Save"}</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ShareModal open={Boolean(shareAward)} onClose={() => setShareAward(null)} title="Share Award" type="award" data={shareAward ? { title: shareAward.title || shareAward.name, description: shareAward.description, institution: shareAward.institution || shareAward.issuer || shareAward.awardingBody, year: shareAward.year || shareAward.awardDate } : {}} />
    </div>
  );
}
