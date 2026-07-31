import { useScholarData } from "@/context/ScholarDataContext";
import { Briefcase } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function PublicExperience() {
  const { experience } = useScholarData();
  const publishableExperience = experience.map(exp => ({
    ...exp,
    position: exp.position || exp.role || "",
    organisation: exp.organisation || exp.company || "",
    country: exp.country || exp.location || "",
    startDate: exp.startDate || exp.start || "",
    endDate: exp.endDate ?? (exp.end === "Present" ? null : exp.end ?? null),
    currentlyWorking: exp.currentlyWorking || exp.end === "Present",
    responsibilities: exp.responsibilities || exp.description || "",
  })).filter(exp => String(exp.position).trim() && String(exp.organisation).trim() && String(exp.startDate).trim() && exp.reviewStatus !== "rejected" && exp.reviewStatus !== "pending");

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 box-border">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Experience</h1>
        <p className="text-muted-foreground mt-2">Academic and professional career timeline</p>
      </div>

      {publishableExperience.length === 0 ? (
        <div className="text-center py-12 border border-dashed rounded-xl">
          <p className="text-muted-foreground">No experience records available.</p>
        </div>
      ) : (
        <div className="relative">
          {/* Timeline line */}
          <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-border" />

          <div className="space-y-8">
            {publishableExperience.map((exp, i) => (
              <div key={exp.id} className="relative pl-16 animate-fade-in-up" style={{ animationDelay: `${i * 100}ms` }}>
                {/* Timeline dot */}
                <div className="absolute left-4 top-5 w-4 h-4 rounded-full border-2 border-primary bg-background" />

                <div className="glass-card hover-lift rounded-xl p-6 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <Briefcase className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <h3 className="font-bold text-base">{exp.position}</h3>
                        <p className="text-sm text-muted-foreground">{exp.organisation} · {exp.country}</p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <p className="text-sm text-muted-foreground">
                        {exp.startDate} – {exp.currentlyWorking ? "Present" : exp.endDate}
                      </p>
                      {exp.currentlyWorking && (
                        <Badge variant="default" className="text-xs">Current</Badge>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Responsibilities</p>
                    <p className="text-sm text-muted-foreground">{exp.responsibilities}</p>
                  </div>

                  {exp.achievements && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Key Achievements</p>
                      <p className="text-sm text-muted-foreground">{exp.achievements}</p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
