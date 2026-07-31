import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useScholarData } from "@/context/ScholarDataContext";
import { 
  Calendar, 
  Clock, 
  Search, 
  Newspaper, 
  BookOpen,
  ChevronRight
} from "lucide-react";
import { useOptionalPublicScholar } from "@/context/PublicScholarContext";
import { getCanonicalPublicProfileUrl, getCanonicalScholarUrl } from "@/lib/publicRoutes";

export function PublicBlog() {
  const { blogPosts, featureSettings, scholarProfile } = useScholarData();
  const viewedScholar = useOptionalPublicScholar();
  const profilePath = viewedScholar?.identity ? viewedScholar.pagePath("home") : "/profile";
  const blogPath = viewedScholar?.identity ? viewedScholar.pagePath("blog") : "/blog";
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  // If blog public visibility is OFF, return forbidden notice
  if (!featureSettings?.blogPublic) {
    return (
      <div className="max-w-md mx-auto py-20 px-4 text-center space-y-4">
        <Newspaper className="h-12 w-12 text-muted-foreground mx-auto" />
        <h1 className="text-xl font-bold text-foreground">Blog Offline</h1>
        <p className="text-sm text-muted-foreground leading-normal">
          The blog is not enabled for this profile. Please enable "Show Blog on Public Profile" in theme settings.
        </p>
        <Link to={profilePath}>
          <Button variant="outline" size="sm" className="mt-2">Back to Homepage</Button>
        </Link>
      </div>
    );
  }

  // Filter posts (only show Published status)
  const publishedPosts = blogPosts.filter((p) => p.status === "Published");

  const filteredPosts = publishedPosts.filter((post) => {
    const matchesSearch = 
      post.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
      post.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesCategory = 
      selectedCategory === "All" || post.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const categories = ["All", "Research Insights", "Academic Life", "Project Updates", "Conferences", "Commentary"];

  // Helper to compute reading time
  const getReadingTime = (content: string) => {
    const words = content.trim().split(/\s+/).length;
    const min = Math.ceil(words / 200);
    return `${min} min read`;
  };

  const authorName = scholarProfile.fullName || scholarProfile.name || "Scholar Profile";

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 space-y-8 box-border">
      {/* Title area */}
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">Academic Insights & Blog</h1>
        <p className="text-sm text-muted-foreground">
          Academic commentary, research summaries, and scientific analysis from {authorName}'s desk.
        </p>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row items-center gap-4 bg-muted/20 border p-4 rounded-xl">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search posts or tags..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9"
          />
        </div>
        
        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5 w-full md:w-auto">
          {categories.map((cat) => (
            <Button
              key={cat}
              variant={selectedCategory === cat ? "default" : "ghost"}
              onClick={() => setSelectedCategory(cat)}
              className="text-xs h-8 px-3 py-1 font-medium"
            >
              {cat === "All" ? "All Categories" : cat}
            </Button>
          ))}
        </div>
      </div>

      {/* POSTS GRID */}
      {filteredPosts.length > 0 ? (
        <div className="grid md:grid-cols-3 gap-6">
          {filteredPosts.map((post) => {
            const postUrl = `${viewedScholar?.identity ? getCanonicalScholarUrl(viewedScholar.identity.publicSlug) : getCanonicalPublicProfileUrl()}/blog/${post.slug}`;
            const shareText = `${authorName} on Scholarivo: ${post.title}`;
            const linkedinUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(postUrl)}`;
            const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(postUrl)}`;
            const xUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(postUrl)}`;

            return (
              <article key={post.id} className="glass-card rounded-xl overflow-hidden border border-border/80 flex flex-col justify-between hover:border-primary/30 transition-all duration-200">
                <div className="space-y-4">
                  {/* Image */}
                  <div className="h-40 overflow-hidden relative bg-muted">
                    <img 
                      src={post.coverImage} 
                      alt={post.title}
                      className="w-full h-full object-cover transition-transform hover:scale-105 duration-300"
                    />
                    <Badge className="absolute top-2 left-2 text-[9px] font-semibold">{post.category}</Badge>
                  </div>

                  <div className="p-5 space-y-2">
                    {/* Meta info */}
                    <div className="flex items-center gap-3 text-[10px] text-muted-foreground font-medium">
                      <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {new Date(post.createdAt).toLocaleDateString()}</span>
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {getReadingTime(post.content)}</span>
                    </div>

                    <h3 className="font-bold text-base text-foreground leading-snug line-clamp-2">
                      {post.title}
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
                      {post.summary}
                    </p>

                    <div className="flex flex-wrap gap-1 pt-1.5">
                      {post.tags.map((tag) => (
                        <Badge key={tag} variant="secondary" className="text-[8px] px-1 py-px">{tag}</Badge>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-5 pt-0 border-t border-border/40 mt-4 flex items-center justify-between">
                  <Link to={`${blogPath}/${post.slug}`} className="w-full">
                    <Button variant="outline" size="sm" className="w-full text-xs gap-1">
                      Read More <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>

                  {/* Share buttons (if enabled in settings) */}
                  {featureSettings.allowBlogSharing && (
                    <div className="flex items-center gap-1 ml-2">
                      <a href={linkedinUrl} target="_blank" rel="noopener noreferrer" title="Share to LinkedIn">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-[#0a66c2] hover:bg-[#0a66c2]/10">
                          <span className="text-[10px] font-bold">in</span>
                        </Button>
                      </a>
                      <a href={facebookUrl} target="_blank" rel="noopener noreferrer" title="Share to Facebook">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-[#1877f2] hover:bg-[#1877f2]/10">
                          <span className="text-[10px] font-bold">f</span>
                        </Button>
                      </a>
                      <a href={xUrl} target="_blank" rel="noopener noreferrer" title="Share to X (Twitter)">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-black hover:bg-black/10">
                          <span className="text-[10px] font-bold">X</span>
                        </Button>
                      </a>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="py-20 text-center space-y-3 bg-muted/10 border rounded-xl border-dashed">
          <BookOpen className="h-10 w-10 text-muted-foreground mx-auto" />
          <p className="text-sm font-semibold text-muted-foreground">No published posts found</p>
          <p className="text-xs text-muted-foreground/75">There are no matching articles currently published for this category.</p>
        </div>
      )}
    </div>
  );
}
