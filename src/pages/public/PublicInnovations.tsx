import { innovations } from "@/data/mockData";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExternalLink } from "lucide-react";

const STAGE_COLORS: Record<string, string> = {
  Prototype: "bg-blue-50 text-blue-700 border-blue-200",
  Concept: "bg-purple-50 text-purple-700 border-purple-200",
  Beta: "bg-green-50 text-green-700 border-green-200",
};

export function PublicInnovations() {
  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 box-border">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Research Innovations</h1>
        <p className="text-muted-foreground mt-2">Tools, platforms, and innovations in development</p>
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
                className={`text-xs border ${STAGE_COLORS[item.stage] || ""}`}
              >
                {item.stage}
              </Badge>
              <Badge variant="secondary" className="text-xs">{item.launchStatus}</Badge>
            </div>

            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
              style={{ background: "var(--accent)" }}
            >
              {item.name.charAt(0)}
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
              {item.tags.map((tag) => (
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
    </div>
  );
}
