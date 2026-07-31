import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useScholarData } from "@/context/ScholarDataContext";
import { Eye, Mail, CheckCircle2, Archive, Trash2, HandshakeIcon, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

type Status = "Pending" | "Interested" | "Archived";

export function AdminCollaborations() {
  const { collaborationRequests: requests, setCollaborationRequests: setRequests } = useScholarData();
  const [viewReq, setViewReq] = useState<any | null>(null);

  const updateStatus = (id: number, status: Status) => {
    setRequests(requests.map((r) => (r.id === id ? { ...r, status } : r)));
  };

  const deleteReq = (id: number) => {
    setRequests(requests.filter((r) => r.id !== id));
  };

  const pending = requests.filter((r) => r.status === "Pending");
  const interested = requests.filter((r) => r.status === "Interested");
  const archived = requests.filter((r) => r.status === "Archived");

  const RequestCard = ({ req }: { req: typeof requests[0] }) => (
    <div className="glass-card rounded-xl p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-sm">{req.name}</h3>
          <p className="text-xs text-muted-foreground">{req.affiliation} · {req.country}</p>
          <p className="text-xs text-muted-foreground">{req.email}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge
            variant="outline"
            className={cn("text-xs",
              req.status === "Pending" ? "text-amber-600 border-amber-200 bg-amber-50" :
              req.status === "Interested" ? "text-green-600 border-green-200 bg-green-50" :
              "text-gray-500 border-gray-200"
            )}
          >
            {req.status === "Pending" && <Clock className="h-3 w-3 mr-1 inline" />}
            {req.status === "Interested" && <CheckCircle2 className="h-3 w-3 mr-1 inline" />}
            {req.status}
          </Badge>
          <p className="text-xs text-muted-foreground">{req.dateReceived}</p>
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">Project of Interest</p>
        <p className="text-xs text-foreground line-clamp-1">{req.projectOfInterest}</p>
      </div>
      <p className="text-xs text-muted-foreground line-clamp-2">{req.message}</p>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" className="gap-1 text-xs h-7" onClick={() => setViewReq(req)}>
          <Eye className="h-3 w-3" /> View
        </Button>
        <Button size="sm" variant="ghost" className="gap-1 text-xs h-7" asChild>
          <a href={`mailto:${req.email}`}><Mail className="h-3 w-3" /> Reply</a>
        </Button>
        {req.status !== "Interested" && (
          <Button size="sm" variant="ghost" className="gap-1 text-xs h-7 text-green-600" onClick={() => updateStatus(req.id, "Interested")}>
            <HandshakeIcon className="h-3 w-3" /> Interested
          </Button>
        )}
        {req.status !== "Archived" && (
          <Button size="sm" variant="ghost" className="gap-1 text-xs h-7" onClick={() => updateStatus(req.id, "Archived")}>
            <Archive className="h-3 w-3" /> Archive
          </Button>
        )}
        <Button size="sm" variant="ghost" className="gap-1 text-xs h-7 text-destructive" onClick={() => deleteReq(req.id)}>
          <Trash2 className="h-3 w-3" /> Delete
        </Button>
      </div>
    </div>
  );

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Collaboration Requests</h1>
        <p className="text-muted-foreground mt-0.5">
          {pending.length} pending · {interested.length} interested · {archived.length} archived
        </p>
        <div className="mt-3 p-3 rounded-lg bg-blue-50/50 dark:bg-blue-950/10 border border-blue-100 dark:border-blue-900/30 text-xs text-blue-700 dark:text-blue-300">
          <strong>Note:</strong> Connection requests are for Scholarivo Network profiles. Collaboration requests are for project or research inquiries.
        </div>
      </div>

      {pending.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-semibold text-sm text-amber-600 flex items-center gap-2">
            <Clock className="h-4 w-4" /> Pending ({pending.length})
          </h2>
          {pending.map((r) => <RequestCard key={r.id} req={r} />)}
        </div>
      )}

      {interested.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-semibold text-sm text-green-600 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> Interested ({interested.length})
          </h2>
          {interested.map((r) => <RequestCard key={r.id} req={r} />)}
        </div>
      )}

      {archived.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-semibold text-sm text-muted-foreground flex items-center gap-2">
            <Archive className="h-4 w-4" /> Archived ({archived.length})
          </h2>
          {archived.map((r) => <RequestCard key={r.id} req={r} />)}
        </div>
      )}

      <Dialog open={!!viewReq} onOpenChange={() => setViewReq(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Collaboration Request</DialogTitle>
          </DialogHeader>
          {viewReq && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-xs text-muted-foreground">Name</p><p className="font-medium">{viewReq.name}</p></div>
                <div><p className="text-xs text-muted-foreground">Email</p><p className="font-medium">{viewReq.email}</p></div>
                <div><p className="text-xs text-muted-foreground">Affiliation</p><p className="font-medium">{viewReq.affiliation}</p></div>
                <div><p className="text-xs text-muted-foreground">Country</p><p className="font-medium">{viewReq.country}</p></div>
                <div className="col-span-2"><p className="text-xs text-muted-foreground">Project of Interest</p><p className="font-medium">{viewReq.projectOfInterest}</p></div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">Message</p>
                <p className="text-sm leading-relaxed bg-muted/40 rounded-lg p-3">{viewReq.message}</p>
              </div>
              <div className="flex gap-2">
                <Button className="flex-1 gap-2" asChild>
                  <a href={`mailto:${viewReq.email}`}><Mail className="h-4 w-4" /> Reply by Email</a>
                </Button>
                <Button variant="outline" className="gap-2" onClick={() => { updateStatus(viewReq.id, "Interested"); setViewReq(null); }}>
                  <HandshakeIcon className="h-4 w-4" /> Mark Interested
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
