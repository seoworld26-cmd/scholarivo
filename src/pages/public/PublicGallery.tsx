import { useScholarData } from "@/context/ScholarDataContext";
import { Badge } from "@/components/ui/badge";
import { Images } from "lucide-react";

export function PublicGallery() {
  const { galleryItems, scholarProfile } = useScholarData();
  const publicItems = galleryItems.filter((i) => i.showOnHomepage);

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 box-border">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Gallery</h1>
        <p className="text-muted-foreground mt-2">
          Moments, events, and milestones from {scholarProfile.fullName || scholarProfile.name || "the"}'s academic journey
        </p>
      </div>

      {publicItems.length === 0 ? (
        <div className="text-center py-12 border border-dashed rounded-xl">
          <p className="text-muted-foreground">No gallery items visible.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {publicItems.map((item, i) => (
            <div
              key={item.id}
              className="glass-card hover-lift rounded-xl overflow-hidden space-y-0 animate-fade-in-up"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="w-full h-48 bg-muted/40 border-b border-border flex items-center justify-center">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                ) : (
                  <Images className="h-10 w-10 text-muted-foreground/40" />
                )}
              </div>
              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-sm leading-snug">{item.title}</h3>
                  <Badge variant="secondary" className="text-xs shrink-0">{item.category}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{item.date}</p>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
