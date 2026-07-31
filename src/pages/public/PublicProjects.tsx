import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShareModal } from "@/components/ShareModal";
import { CollaborationRequestModal } from "@/components/CollaborationRequestModal";
import { useScholarData } from "@/context/ScholarDataContext";
import { Eye, Share2, HandshakeIcon, Calendar, CheckCircle2, Clock, ExternalLink, Lightbulb } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const INNOVATION_STAGE_COLORS: Record<string, string> = {
  Prototype: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400",
  Concept: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-400",
  Beta: "bg-green-50 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400",
};

export function PublicProjects() {
  const { projects, innovations } = useScholarData();
  const [shareOpen, setShareOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [filter, setFilter] = useState<"All" | "Ongoing" | "Completed">("All");

  const filtered = projects.filter((p) => filter === "All" || p.status === filter);

  const openDetail = (project: any) => {
    setSelectedProject(project);
    setDetailOpen(true);
  };

  const openCollab = (project: any) => {
    setSelectedProject(project);
    setCollabOpen(true);
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 box-border">
      {/* Section 1: Research Projects */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Research Projects</h1>
        <p className="text-muted-foreground mt-2">
          {projects.filter((p) => p.status === "Ongoing").length} ongoing ·{" "}
          {projects.filter((p) => p.status === "Completed").length} completed
        </p>
      </div>

      <div className="flex gap-2 mb-6">
        {(["All", "Ongoing", "Completed"] as const).map((f) => (
          <Button
            key={f}
            variant={filter === f ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(f)}
          >
            {f}
          </Button>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {filtered.map((project, i) => (
          <div
            key={project.id}
            className="glass-card hover-lift rounded-xl p-6 space-y-4 animate-fade-in-up"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="text-xs">{project.category}</Badge>
              <Badge
                variant="outline"
                className={cn("text-xs", project.status === "Ongoing"
                  ? "text-green-600 border-green-200 bg-green-50 dark:bg-green-900/20 dark:border-green-800"
                  : "text-gray-600 border-gray-200 bg-gray-50 dark:bg-gray-800/20 dark:border-gray-700"
                )}
              >
                {project.status === "Ongoing" ? (
                  <Clock className="h-3 w-3 mr-1 inline" />
                ) : (
                  <CheckCircle2 className="h-3 w-3 mr-1 inline" />
                )}
                {project.status}
              </Badge>
            </div>

            <h3 className="font-semibold text-base leading-snug">{project.title}</h3>
            <p className="text-sm text-muted-foreground">{project.shortDescription}</p>

            {project.status === "Ongoing" && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Progress</span>
                  <span className="font-medium text-foreground">{project.progress}%</span>
                </div>
                <div className="h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: `${project.progress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Calendar className="h-3 w-3" />
              <span>
                {project.startDate} →{" "}
                {project.completedDate || project.expectedEndDate || "Ongoing"}
              </span>
            </div>

            <div className="flex flex-wrap gap-1">
              {project.tags && project.tags.slice(0, 3).map((tag: string) => (
                <Badge key={tag} variant="outline" className="text-xs">{tag}</Badge>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 pt-1">
              <Button size="sm" variant="outline" className="gap-1.5 justify-center" onClick={() => openDetail(project)}>
                <Eye className="h-3.5 w-3.5" />
                View Details
              </Button>
              <Button size="sm" variant="ghost" className="gap-1.5 justify-center" onClick={() => setShareOpen(true)}>
                <Share2 className="h-3.5 w-3.5" />
                Share
              </Button>
              <Button size="sm" variant="default" className="gap-1.5 justify-center col-span-2 sm:col-span-1" onClick={() => openCollab(project)}>
                <HandshakeIcon className="h-3.5 w-3.5" />
                Request Collaboration
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Thin divider */}
      <hr className="my-10 border-border/60 dark:border-primary/15" />

      {/* Section 2: Innovations */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-2">
          <Lightbulb className="h-6 w-6 text-primary" />
          <h2 className="text-2xl font-bold text-foreground">Innovations</h2>
        </div>
        <p className="text-muted-foreground">
          Tools, platforms, and innovation initiatives in development.
        </p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {innovations.map((item, i) => (
          <div
            key={item.id}
            className="glass-card hover-lift rounded-xl p-6 space-y-4 animate-fade-in-up"
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <div className="flex items-center justify-between">
              <Badge
                variant="outline"
                className={`text-xs border ${INNOVATION_STAGE_COLORS[item.stage] || ""}`}
              >
                {item.stage}
              </Badge>
              <Badge variant="secondary" className="text-xs">{item.launchStatus}</Badge>
            </div>

            {/* Replaced alphabet initials icon with a clean themed Lightbulb icon */}
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Lightbulb className="h-5 w-5 text-primary" />
            </div>

            <div>
              <h3 className="font-bold text-lg">{item.name}</h3>
              <p className="text-sm text-primary font-medium mt-0.5">{item.purpose}</p>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Problem Solved</p>
              <p className="text-sm text-muted-foreground">{item.problemSolved}</p>
            </div>

            <p className="text-sm text-muted-foreground">{item.description}</p>

            <div className="flex flex-wrap gap-1">
              {item.tags && item.tags.map((tag: string) => (
                <Badge key={tag} variant="outline" className="text-xs">{tag}</Badge>
              ))}
            </div>

            {item.demoLink && (
              <Button variant="outline" size="sm" className="gap-1.5 w-full" asChild>
                <a href={item.demoLink} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  View Demo
                </a>
              </Button>
            )}
          </div>
        ))}
      </div>

      {/* Detail Modal */}
      <Dialog open={detailOpen} onOpenChange={() => setDetailOpen(false)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base leading-snug">{selectedProject?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{selectedProject?.category}</Badge>
              <Badge variant="outline">{selectedProject?.status}</Badge>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">{selectedProject?.detailedDescription}</p>
            {selectedProject?.status === "Ongoing" && (
              <div className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">Progress</span>
                  <span>{selectedProject.progress}%</span>
                </div>
                <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: `${selectedProject.progress}%` }} />
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="font-medium">Start Date</p>
                <p className="text-muted-foreground">{selectedProject?.startDate}</p>
              </div>
              <div>
                <p className="font-medium">{selectedProject?.status === "Completed" ? "Completed" : "Expected End"}</p>
                <p className="text-muted-foreground">
                  {selectedProject?.completedDate || selectedProject?.expectedEndDate}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {selectedProject?.tags && selectedProject?.tags.map((tag: string) => (
                <Badge key={tag} variant="outline" className="text-xs">{tag}</Badge>
              ))}
            </div>
            <Button
              className="w-full gap-2"
              onClick={() => {
                setDetailOpen(false);
                if (selectedProject) openCollab(selectedProject);
              }}
            >
              <HandshakeIcon className="h-4 w-4" />
              Request Collaboration
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} title="Share Project" type="project" />
      <CollaborationRequestModal
        open={collabOpen}
        onClose={() => setCollabOpen(false)}
        projectTitle={selectedProject?.title}
      />
    </div>
  );
}
