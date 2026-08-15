import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useScholarData } from "@/context/ScholarDataContext";
import { Save, ExternalLink, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useEffect } from "react";
import { saveOwnResearchIdentityLinks } from "@/lib/scholarSyncRepository";

export function AdminLinks() {
  const { toast } = useToast();
  const { scholarProfile, setScholarProfile } = useScholarData();
  const [form, setForm] = useState({ ...scholarProfile });

  useEffect(() => {
    setForm({ ...scholarProfile });
  }, [scholarProfile]);

  const handleSave = async () => {
    try {
      await saveOwnResearchIdentityLinks(form.googleScholar || "", form.scopus || "");
      setScholarProfile(form);
      toast({ title: "Links saved", description: "Your canonical research identity links have been updated." });
    } catch (error) {
      toast({ title: "Links not saved", description: error instanceof Error ? error.message : "Research identities could not be saved.", variant: "destructive" });
    }
  };

  const fields: Array<{ key: string; label: string; placeholder: string; required: boolean; note?: string; warning?: string }> = [
    { key: "scopus", label: "Scopus Author ID or Profile Link", placeholder: "https://scopus.com/authid/...", required: true, note: "Your primary research identity on Scopus" },
    { key: "googleScholar", label: "Google Scholar Profile Link", placeholder: "https://scholar.google.com/citations?user=...", required: false },
    { key: "orcid", label: "ORCID ID or Link", placeholder: "https://orcid.org/0000-0000-0000-0000", required: false },
    { key: "wos", label: "Web of Science Researcher Profile", placeholder: "https://wos.com/researcher/...", required: false },
    { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/in/...", required: false },
    { key: "researchGate", label: "ResearchGate", placeholder: "https://researchgate.net/profile/...", required: false },
    { key: "facebook", label: "Facebook (Optional)", placeholder: "https://facebook.com/...", required: false },
    { key: "whatsapp", label: "WhatsApp (Optional)", placeholder: "+60 12-345 6789", required: false, warning: "Only show WhatsApp publicly if you are comfortable sharing direct contact access." },
    { key: "personalWebsite", label: "Personal Website", placeholder: "https://yourwebsite.com", required: false },
    { key: "email", label: "Email", placeholder: "your@email.com", required: false },
  ];

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Research Identity Links</h1>
          <p className="text-muted-foreground mt-0.5">Connect your academic profiles and social platforms</p>
        </div>
        <Button onClick={handleSave} className="gap-2">
          <Save className="h-4 w-4" />
          Save Links
        </Button>
      </div>

      <div className="glass-card rounded-xl p-6 space-y-5">
        {fields.map((field) => (
          <div key={field.key} className="space-y-2">
            <div className="flex items-center gap-2">
              <Label>{field.label}</Label>
              {field.required && <span className="text-xs text-primary font-medium">Primary</span>}
            </div>
            <div className="flex gap-2">
              <Input
                value={(form as unknown as Record<string, string>)[field.key] || ""}
                onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                placeholder={field.placeholder}
                className="flex-1"
              />
              {(form as unknown as Record<string, string>)[field.key] && (
                <Button variant="ghost" size="icon" asChild>
                  <a href={(form as unknown as Record<string, string>)[field.key]} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
              )}
            </div>
            {"note" in field && field.note && (
              <p className="text-xs text-muted-foreground">{field.note}</p>
            )}
            {"warning" in field && field.warning && (
              <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-2.5">
                <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                <p className="text-xs text-amber-700">{field.warning}</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
