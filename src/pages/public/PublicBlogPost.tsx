import { useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useScholarData } from "@/context/ScholarDataContext";
import { 
  Calendar, 
  Clock, 
  ArrowLeft, 
  Share2, 
  BookOpen, 
  Layers,
  ArrowUpRight
} from "lucide-react";
import { useOptionalPublicScholar } from "@/context/PublicScholarContext";
import { getCanonicalPublicProfileUrl, getCanonicalScholarUrl } from "@/lib/publicRoutes";

export function PublicBlogPost() {
  const { slug } = useParams<{ slug: string }>();
  const { blogPosts, scholarProfile, publications, projects, featureSettings } = useScholarData();
  const viewedScholar = useOptionalPublicScholar();
  const blogPath = viewedScholar?.identity ? viewedScholar.pagePath("blog") : "/blog";

  // Find matching published post
  const post = blogPosts.find((p) => p.slug === slug && p.status === "Published");

  // SEO Update
  useEffect(() => {
    if (post) {
      const author = scholarProfile.fullName || scholarProfile.name || "Scholar Profile";
      document.title = `${post.seoTitle || post.title} | ${author} - Scholarivo`;
    }
  }, [post, scholarProfile]);

  if (!post) {
    return (
      <div className="max-w-md mx-auto py-20 px-4 text-center space-y-4">
        <h1 className="text-xl font-bold text-foreground">Article Not Found</h1>
        <p className="text-sm text-muted-foreground">
          The article you are looking for does not exist or has been set to private.
        </p>
        <Link to={blogPath}>
          <Button variant="outline" size="sm">Back to Blog Directory</Button>
        </Link>
      </div>
    );
  }

  // Find related publication / project
  const relatedPubObj = post.relatedPublicationId 
    ? publications.find((p: any) => p.id.toString() === post.relatedPublicationId) 
    : null;

  const relatedProjObj = post.relatedProjectId 
    ? projects.find((p: any) => p.id.toString() === post.relatedProjectId) 
    : null;

  // Simple Markdown-to-HTML parser helper for lightweight rendering
  const renderContent = (text: string) => {
    return text.split("\n").map((line, idx) => {
      const trimmed = line.trim();
      
      // 1. Heading
      if (trimmed.startsWith("###")) {
        return <h3 key={idx} className="text-lg font-bold text-foreground mt-6 mb-2">{trimmed.replace(/^###\s*/, "")}</h3>;
      }
      if (trimmed.startsWith("##")) {
        return <h2 key={idx} className="text-xl font-bold text-foreground mt-8 mb-3">{trimmed.replace(/^##\s*/, "")}</h2>;
      }
      
      // 2. Blockquote
      if (trimmed.startsWith(">")) {
        return (
          <blockquote key={idx} className="border-l-4 border-primary/65 pl-4 italic text-muted-foreground my-4 bg-muted/20 p-2.5 rounded-r">
            {trimmed.replace(/^>\s*/, "")}
          </blockquote>
        );
      }
      
      // 3. Bullet list
      if (trimmed.startsWith("-") || trimmed.startsWith("*")) {
        return <li key={idx} className="list-disc ml-6 my-1 text-xs text-foreground/90 leading-relaxed">{trimmed.replace(/^[-*]\s*/, "")}</li>;
      }

      // 4. Numbered list
      if (/^\d+\./.test(trimmed)) {
        return <li key={idx} className="list-decimal ml-6 my-1 text-xs text-foreground/90 leading-relaxed">{trimmed.replace(/^\d+\.\s*/, "")}</li>;
      }

      // 5. Empty line
      if (trimmed === "") {
        return <div key={idx} className="h-3" />;
      }

      // Inline styles replacement (bold / links)
      // Standard text line
      return <p key={idx} className="text-xs text-foreground/90 leading-relaxed my-2">{trimmed}</p>;
    });
  };

  const getReadingTime = (content: string) => {
    const words = content.trim().split(/\s+/).length;
    const min = Math.ceil(words / 200);
    return `${min} min read`;
  };

  const authorName = scholarProfile.fullName || scholarProfile.name || "Scholar Profile";
  const postUrl = `${viewedScholar?.identity ? getCanonicalScholarUrl(viewedScholar.identity.publicSlug) : getCanonicalPublicProfileUrl()}/blog/${post.slug}`;
  const shareText = `${authorName} on Scholarivo: ${post.title}`;
  const linkedinUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(postUrl)}`;
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(postUrl)}`;
  const xUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(postUrl)}`;

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 space-y-6 box-border">
      <Link to={blogPath}>
        <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to Articles
        </Button>
      </Link>

      <article className="space-y-6 max-w-3xl mx-auto">
        {/* Cover image */}
        {post.coverImage && (
          <div className="h-64 sm:h-96 rounded-2xl overflow-hidden bg-muted border">
            <img 
              src={post.coverImage} 
              alt={post.title} 
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Badge className="text-[10px] font-semibold tracking-wider uppercase">{post.category}</Badge>
            
            {/* Share link panel */}
            {featureSettings.allowBlogSharing && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-muted-foreground font-semibold flex items-center gap-1">
                  <Share2 className="h-3 w-3" /> Share:
                </span>
                <a href={linkedinUrl} target="_blank" rel="noopener noreferrer" title="LinkedIn Share">
                  <Button variant="ghost" size="icon" className="h-6 w-6 text-[#0a66c2] hover:bg-[#0a66c2]/10 text-[9px] font-bold">in</Button>
                </a>
                <a href={facebookUrl} target="_blank" rel="noopener noreferrer" title="Facebook Share">
                  <Button variant="ghost" size="icon" className="h-6 w-6 text-[#1877f2] hover:bg-[#1877f2]/10 text-[9px] font-bold">f</Button>
                </a>
                <a href={xUrl} target="_blank" rel="noopener noreferrer" title="X Share">
                  <Button variant="ghost" size="icon" className="h-6 w-6 text-black hover:bg-black/10 text-[9px] font-bold">X</Button>
                </a>
              </div>
            )}
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-foreground leading-tight">
            {post.title}
          </h1>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground border-y py-3">
            <span>By <strong>{authorName}</strong></span>
            <span>•</span>
            <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {new Date(post.createdAt).toLocaleDateString()}</span>
            <span>•</span>
            <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {getReadingTime(post.content)}</span>
          </div>
        </div>

        {/* Content body */}
        <div className="prose prose-sm dark:prose-invert max-w-none pt-2">
          {renderContent(post.content)}
        </div>

        {/* Tags */}
        <div className="flex flex-wrap gap-1.5 pt-4">
          {post.tags.map((tag) => (
            <Badge key={tag} variant="outline" className="text-[10px]">{tag}</Badge>
          ))}
        </div>

        {/* Tagged Network scholars */}
        {post.taggedScholars && post.taggedScholars.length > 0 && (
          <div className="bg-muted/10 border p-4 rounded-xl space-y-2 mt-8">
            <h3 className="text-xs font-bold uppercase tracking-wider text-primary">Tagged Network Scholars</h3>
            <div className="flex flex-wrap gap-2">
              {post.taggedScholars.map((schId) => (
                <Badge key={schId} variant="secondary" className="text-xs py-1">
                  Tag ID: {schId}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Related publication/project panels */}
        {(relatedPubObj || relatedProjObj) && (
          <div className="grid md:grid-cols-2 gap-4 mt-10 pt-6 border-t">
            {relatedPubObj && (
              <div className="border rounded-xl p-4 bg-muted/10 space-y-2">
                <div className="flex items-center gap-1.5 text-primary">
                  <BookOpen className="h-4 w-4" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Related Publication</span>
                </div>
                <h4 className="font-semibold text-xs leading-snug">{relatedPubObj.title}</h4>
                <p className="text-[9px] text-muted-foreground">{relatedPubObj.authors} · <em>{relatedPubObj.journal}</em></p>
                {relatedPubObj.doi && (
                  <a href={`https://doi.org/${relatedPubObj.doi}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[9px] text-primary hover:underline font-medium">
                    View DOI <ArrowUpRight className="h-2.5 w-2.5" />
                  </a>
                )}
              </div>
            )}

            {relatedProjObj && (
              <div className="border rounded-xl p-4 bg-muted/10 space-y-2">
                <div className="flex items-center gap-1.5 text-primary">
                  <Layers className="h-4 w-4" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Related Project</span>
                </div>
                <h4 className="font-semibold text-xs leading-snug">{relatedProjObj.title}</h4>
                <p className="text-[9px] text-muted-foreground">Role: {relatedProjObj.role} · Funding Body: {relatedProjObj.fundingBody}</p>
                <p className="text-[9px] text-muted-foreground">Grant Amount: {relatedProjObj.fundingAmount} ({relatedProjObj.period})</p>
              </div>
            )}
          </div>
        )}
      </article>
    </div>
  );
}
