import { useScholarData } from "@/context/ScholarDataContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExternalLink, GraduationCap } from "lucide-react";

const LEVEL_COLORS: Record<string, string> = {
  Undergraduate: "bg-blue-50 text-blue-700 border-blue-200",
  Postgraduate: "bg-purple-50 text-purple-700 border-purple-200",
};

export function PublicTeaching() {
  const { teachingCourses } = useScholarData();
  const publicCourses = teachingCourses.filter((c) => c.showPublicly);

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 box-border">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Teaching</h1>
        <p className="text-muted-foreground mt-2">Current courses and teaching responsibilities</p>
      </div>

      {publicCourses.length === 0 ? (
        <div className="text-center py-12 border border-dashed rounded-xl">
          <p className="text-muted-foreground">No teaching courses available.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {publicCourses.map((course, i) => (
            <div
              key={course.id}
              className="glass-card hover-lift rounded-xl p-6 space-y-4 animate-fade-in-up"
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <GraduationCap className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <Badge
                    variant="outline"
                    className={`text-xs border ${LEVEL_COLORS[course.level] || ""}`}
                  >
                    {course.level}
                  </Badge>
                </div>
              </div>

              <div>
                <h3 className="font-bold text-lg">{course.title}</h3>
                <p className="text-sm text-muted-foreground mt-0.5">{course.institution}</p>
                <p className="text-xs text-primary font-medium mt-0.5">{course.semester}</p>
              </div>

              <p className="text-sm text-muted-foreground">{course.description}</p>

              {course.resourcesLink && (
                <Button variant="outline" size="sm" className="gap-1.5" asChild>
                  <a href={course.resourcesLink} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Course Resources
                  </a>
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
