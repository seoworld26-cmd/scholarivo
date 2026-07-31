import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useScholarData } from "@/context/ScholarDataContext";
import { Plus, Edit, Trash2, Save, GraduationCap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

type Course = any;
const LEVEL_OPTS = ["Undergraduate", "Postgraduate", "Executive", "PhD", "Professional"];

export function AdminTeaching() {
  const { toast } = useToast();
  const { teachingCourses: courses, setTeachingCourses: setCourses } = useScholarData();
  const [editCourse, setEditCourse] = useState<Partial<Course> & { id?: number } | null>(null);
  const [isNew, setIsNew] = useState(false);

  const openNew = () => {
    setIsNew(true);
    setEditCourse({ id: Date.now(), title: "", level: "Undergraduate", institution: "Management and Science University", academicYear: "", semester: "", status: "Current", description: "", resourcesLink: "", showPublicly: true });
  };

  const save = () => {
    if (!editCourse) return;
    if (isNew) setCourses([...courses, editCourse as Course]);
    else setCourses(courses.map((c) => (c.id === editCourse.id ? (editCourse as Course) : c)));
    setEditCourse(null);
    toast({ title: isNew ? "Course added" : "Course updated" });
  };

  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Teaching</h1>
          <p className="text-muted-foreground mt-0.5">Manage your courses and teaching responsibilities</p>
        </div>
        <Button onClick={openNew} className="gap-2"><Plus className="h-4 w-4" /> Add Course</Button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {courses.length === 0 && <div className="col-span-full rounded-xl border border-dashed p-8 text-center"><GraduationCap className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-3 font-semibold">No courses yet</h2><p className="mt-1 text-sm text-muted-foreground">Add a current or past course to build your teaching portfolio.</p><Button className="mt-4" onClick={openNew}><Plus className="mr-2 h-4 w-4" />Add Course</Button></div>}
        {courses.map((course) => (
          <div key={course.id} className="glass-card rounded-xl p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <GraduationCap className="h-4 w-4 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-sm">{course.title}</h3>
                <p className="text-xs text-muted-foreground">{course.institution}</p>
                <p className="text-xs text-primary">{course.semester}</p>
              </div>
              <Badge variant="secondary" className="text-xs shrink-0">{course.level}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">{course.description}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="gap-1 text-xs h-7" onClick={() => { setIsNew(false); setEditCourse({ ...course }); }}>
                <Edit className="h-3 w-3" /> Edit
              </Button>
              <Button size="sm" variant="ghost" className="gap-1 text-xs h-7 text-destructive" onClick={() => { setCourses(courses.filter((c) => c.id !== course.id)); toast({ title: "Deleted", variant: "destructive" }); }}>
                <Trash2 className="h-3 w-3" /> Delete
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!editCourse} onOpenChange={() => setEditCourse(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{isNew ? "Add Course" : "Edit Course"}</DialogTitle></DialogHeader>
          {editCourse && (
            <div className="space-y-4">
              <div className="space-y-2"><Label>Course Title *</Label><Input value={editCourse.title || ""} onChange={(e) => setEditCourse({ ...editCourse, title: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Level</Label>
                  <Select value={editCourse.level || ""} onValueChange={(v) => setEditCourse({ ...editCourse, level: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{LEVEL_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label>Semester</Label><Input value={editCourse.semester || ""} onChange={(e) => setEditCourse({ ...editCourse, semester: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-4"><div className="space-y-2"><Label>Academic Year</Label><Input value={editCourse.academicYear || ""} onChange={(e) => setEditCourse({ ...editCourse, academicYear: e.target.value })} placeholder="2025/2026" /></div><div className="space-y-2"><Label>Status</Label><Select value={editCourse.status || "Current"} onValueChange={(v) => setEditCourse({ ...editCourse, status: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Current">Current</SelectItem><SelectItem value="Past">Past</SelectItem></SelectContent></Select></div></div>
              <div className="space-y-2"><Label>Institution</Label><Input value={editCourse.institution || ""} onChange={(e) => setEditCourse({ ...editCourse, institution: e.target.value })} /></div>
              <div className="space-y-2"><Label>Description</Label><Textarea value={editCourse.description || ""} onChange={(e) => setEditCourse({ ...editCourse, description: e.target.value })} rows={3} /></div>
              <div className="space-y-2"><Label>Teaching Resources Link (Optional)</Label><Input value={editCourse.resourcesLink || ""} onChange={(e) => setEditCourse({ ...editCourse, resourcesLink: e.target.value })} placeholder="https://..." /></div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label className="text-sm">Show Publicly</Label>
                <Switch checked={editCourse.showPublicly || false} onCheckedChange={(v) => setEditCourse({ ...editCourse, showPublicly: v })} />
              </div>
              <Button onClick={save} className="w-full gap-2"><Save className="h-4 w-4" /> {isNew ? "Add Course" : "Save"}</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
