import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HandshakeIcon, Upload } from "lucide-react";
import { useScholarData } from "@/context/ScholarDataContext";

interface CollaborationRequestModalProps {
  open: boolean;
  onClose: () => void;
  projectTitle?: string;
}

export function CollaborationRequestModal({ open, onClose, projectTitle }: CollaborationRequestModalProps) {
  const { scholarProfile } = useScholarData();
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      onClose();
    }, 2000);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HandshakeIcon className="h-5 w-5 text-primary" />
            Request Collaboration
          </DialogTitle>
          {projectTitle && (
            <p className="text-sm text-muted-foreground mt-1">
              Project: <span className="font-medium text-foreground">{projectTitle}</span>
            </p>
          )}
        </DialogHeader>

        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-green-100 mx-auto flex items-center justify-center">
              <HandshakeIcon className="h-8 w-8 text-green-600" />
            </div>
            <p className="font-semibold text-lg">Request Sent!</p>
            <p className="text-sm text-muted-foreground">{scholarProfile.fullName || scholarProfile.name || "The scholar"} will review your collaboration request shortly.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Full Name *</Label>
                <Input placeholder="Your full name" required />
              </div>
              <div className="space-y-2">
                <Label>Email *</Label>
                <Input type="email" placeholder="your@email.com" required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Affiliation *</Label>
                <Input placeholder="Your institution" required />
              </div>
              <div className="space-y-2">
                <Label>Country *</Label>
                <Input placeholder="Your country" required />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Area of Interest *</Label>
              <Select>
                <SelectTrigger>
                  <SelectValue placeholder="Select research area" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="esg">ESG</SelectItem>
                  <SelectItem value="finance">Finance</SelectItem>
                  <SelectItem value="wcm">Working Capital Management</SelectItem>
                  <SelectItem value="fintech">Financial Innovation</SelectItem>
                  <SelectItem value="ai">AI for Research</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Message *</Label>
              <Textarea
                placeholder="Describe your research background and how you envision collaborating..."
                rows={4}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>LinkedIn or ORCID (optional)</Label>
              <Input placeholder="https://linkedin.com/in/... or https://orcid.org/..." />
            </div>

            <div className="space-y-2">
              <Label>Attach CV (optional)</Label>
              <div className="border-2 border-dashed border-border rounded-lg p-4 text-center cursor-pointer hover:bg-muted/40 transition-colors">
                <Upload className="h-6 w-6 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">Click to upload CV (PDF)</p>
                <p className="text-xs text-muted-foreground mt-1">CV upload will be enabled in a future version</p>
              </div>
            </div>

            <Button type="submit" className="w-full">
              Send Collaboration Request
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
