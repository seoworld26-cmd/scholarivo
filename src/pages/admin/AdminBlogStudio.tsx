import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useScholarData } from "@/context/ScholarDataContext";
import type { BlogPost } from "@/context/ScholarDataContext";
import { toast } from "sonner";
import { getCanonicalScholarUrl } from "@/lib/publicRoutes";
import { 
  PenTool, 
  Trash2, 
  Edit, 
  Eye, 
  Plus, 
  Share2, 
  Sparkles, 
  Lock 
} from "lucide-react";

export function AdminBlogStudio() {
  const { 
    featureSettings, 
    setFeatureSettings, 
    blogPosts, 
    setBlogPosts, 
    publications, 
    projects,
    connectedScholars,
    scholarProfile,
    publicIdentity
  } = useScholarData();

  // Mode: "list" | "edit"
  const [editorMode, setEditorMode] = useState<"list" | "edit">("list");
  
  // Editor state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [postTitle, setPostTitle] = useState("");
  const [postSlug, setPostSlug] = useState("");
  const [postSummary, setPostSummary] = useState("");
  const [postCoverImage, setPostCoverImage] = useState("");
  const [postCategory, setPostCategory] = useState("Research Insights");
  const [postTags, setPostTags] = useState("");
  const [postContent, setPostContent] = useState("");
  const [relatedPub, setRelatedPub] = useState("none");
  const [relatedProj, setRelatedProj] = useState("none");
  const [seoTitle, setSeoTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [postStatus, setPostStatus] = useState<"Draft" | "Published">("Draft");
  const [postVisibility, setPostVisibility] = useState<"Public" | "Connected Scholars Only" | "Private">("Public");
  const [selectedScholars, setSelectedScholars] = useState<string[]>([]);

  // Share Dialog state
  const [sharingPost, setSharingPost] = useState<BlogPost | null>(null);

  const handleEnableFeature = () => {
    setFeatureSettings({
      ...featureSettings,
      blogStudio: true
    });
    toast.success("Blog Studio enabled!");
  };

  // Helper to generate slug from title
  const handleTitleChange = (val: string) => {
    setPostTitle(val);
    const slug = val
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .trim();
    setPostSlug(slug);
  };

  // Reset Editor Fields
  const startNewPost = () => {
    setEditingPostId(null);
    setPostTitle("");
    setPostSlug("");
    setPostSummary("");
    setPostCoverImage("");
    setPostCategory("Research Insights");
    setPostTags("");
    setPostContent("");
    setRelatedPub("none");
    setRelatedProj("none");
    setSeoTitle("");
    setMetaDescription("");
    setPostStatus("Draft");
    setPostVisibility("Public");
    setSelectedScholars([]);
    setEditorMode("edit");
  };

  // Edit existing post
  const startEditPost = (post: BlogPost) => {
    setEditingPostId(post.id);
    setPostTitle(post.title);
    setPostSlug(post.slug);
    setPostSummary(post.summary);
    setPostCoverImage(post.coverImage);
    setPostCategory(post.category);
    setPostTags(post.tags.join(", "));
    setPostContent(post.content);
    setRelatedPub(post.relatedPublicationId || "none");
    setRelatedProj(post.relatedProjectId || "none");
    setSeoTitle(post.seoTitle || "");
    setMetaDescription(post.metaDescription || "");
    setPostStatus(post.status);
    setPostVisibility(post.visibility);
    setSelectedScholars(post.taggedScholars || []);
    setEditorMode("edit");
  };

  // Save Blog Post
  const handleSavePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postSlug.trim() || !postContent.trim()) {
      toast.error("Please fill in the title, URL slug, and content.");
      return;
    }

    const tagsArray = postTags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const now = new Date().toISOString();

    if (editingPostId) {
      // Update existing post
      const updated = blogPosts.map((p) => {
        if (p.id === editingPostId) {
          return {
            ...p,
            title: postTitle.trim(),
            slug: postSlug.trim(),
            summary: postSummary.trim(),
            coverImage: postCoverImage.trim() || "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=60",
            category: postCategory,
            tags: tagsArray,
            content: postContent,
            relatedPublicationId: relatedPub === "none" ? undefined : relatedPub,
            relatedProjectId: relatedProj === "none" ? undefined : relatedProj,
            seoTitle: seoTitle.trim() || postTitle.trim(),
            metaDescription: metaDescription.trim() || postSummary.trim(),
            status: postStatus,
            visibility: postVisibility,
            taggedScholars: selectedScholars,
            updatedAt: now
          };
        }
        return p;
      });
      setBlogPosts(updated);
      toast.success("Blog post updated successfully!");
    } else {
      // Add new post
      const newPost: BlogPost = {
        id: Date.now().toString(),
        title: postTitle.trim(),
        slug: postSlug.trim(),
        summary: postSummary.trim(),
        coverImage: postCoverImage.trim() || "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=60",
        category: postCategory,
        tags: tagsArray,
        content: postContent,
        relatedPublicationId: relatedPub === "none" ? undefined : relatedPub,
        relatedProjectId: relatedProj === "none" ? undefined : relatedProj,
        seoTitle: seoTitle.trim() || postTitle.trim(),
        metaDescription: metaDescription.trim() || postSummary.trim(),
        status: postStatus,
        visibility: postVisibility,
        taggedScholars: selectedScholars,
        viewsCount: 0,
        createdAt: now,
        updatedAt: now
      };
      setBlogPosts([...blogPosts, newPost]);
      toast.success("Blog post created successfully!");
    }

    setEditorMode("list");
  };

  // Delete Post
  const handleDeletePost = (id: string) => {
    if (window.confirm("Are you sure you want to delete this blog post?")) {
      setBlogPosts(blogPosts.filter((p) => p.id !== id));
      toast.success("Blog post deleted.");
    }
  };

  // Toggle Publish Status
  const handleTogglePublish = (post: BlogPost) => {
    const nextStatus: "Draft" | "Published" = post.status === "Published" ? "Draft" : "Published";
    const updated = blogPosts.map((p) => 
      p.id === post.id ? { ...p, status: nextStatus, updatedAt: new Date().toISOString() } : p
    );
    setBlogPosts(updated);
    toast.success(`Post status changed to ${nextStatus}.`);
  };

  // Editor Markdown Helpers
  const insertMarkdown = (syntax: string) => {
    const textarea = document.getElementById("content-editor-textarea") as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selected = text.substring(start, end);

    let replacement = "";
    if (syntax === "bold") replacement = `**${selected || "bold text"}**`;
    else if (syntax === "italic") replacement = `*${selected || "italic text"}*`;
    else if (syntax === "heading") replacement = `### ${selected || "Heading"}`;
    else if (syntax === "bullet") replacement = `\n- ${selected || "List item"}`;
    else if (syntax === "number") replacement = `\n1. ${selected || "List item"}`;
    else if (syntax === "quote") replacement = `\n> ${selected || "Quote block"}`;
    else if (syntax === "link") replacement = `[${selected || "Link Text"}](https://)`;
    else if (syntax === "image") replacement = `![${selected || "Image Caption"}](image-url)`;

    setPostContent(text.substring(0, start) + replacement + text.substring(end));
    textarea.focus();
  };

  // AI Outline generator click
  const handleAIClick = (tool: string) => {
    toast.warning(`AI ${tool} tool placeholder active.`, {
      description: "AI writing features will be enabled when an AI provider (e.g. Gemini, OpenAI, Claude) is connected."
    });
  };

  // Share link trigger
  const handleTriggerShare = (post: BlogPost) => {
    setSharingPost(post);
  };

  // If Blog Studio is OFF, show disabled state with Enable button
  if (!featureSettings?.blogStudio) {
    return (
      <div className="p-6 max-w-4xl mx-auto py-16 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-primary/10 mx-auto flex items-center justify-center">
          <PenTool className="h-8 w-8 text-primary" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">Blog Studio</h1>
          <p className="text-muted-foreground max-w-md mx-auto">
            Write, publish, and share academic insights, research articles, and research commentary.
          </p>
        </div>
        <div className="bg-muted/30 border p-4 rounded-xl max-w-md mx-auto">
          <p className="text-xs text-muted-foreground">
            This module is currently toggled OFF in your Feature Visibility settings.
          </p>
        </div>
        <Button onClick={handleEnableFeature} className="gap-1.5 font-semibold">
          Enable Blog Studio
        </Button>
      </div>
    );
  }

  // Dashboard Stats
  const totalPosts = blogPosts.length;
  const publishedCount = blogPosts.filter((p) => p.status === "Published").length;
  const draftCount = blogPosts.filter((p) => p.status === "Draft").length;

  return (
    <div className="p-6 max-w-5xl space-y-8">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Blog Studio</h1>
          <p className="text-muted-foreground mt-0.5">
            Write, publish, and share academic insights from your Scholarivo profile.
          </p>
        </div>
        {editorMode === "list" ? (
          <Button onClick={startNewPost} className="gap-1.5 font-semibold text-xs h-9">
            <Plus className="h-4 w-4" /> New Blog Post
          </Button>
        ) : (
          <Button variant="outline" onClick={() => setEditorMode("list")} className="text-xs h-9">
            Cancel Editor
          </Button>
        )}
      </div>

      {/* DASHBOARD STATS */}
      {editorMode === "list" && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="glass-card rounded-xl p-4 border border-border/80 text-center space-y-1">
            <p className="text-2xl font-bold text-primary">{totalPosts}</p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Total Posts</p>
          </div>
          <div className="glass-card rounded-xl p-4 border border-border/80 text-center space-y-1">
            <p className="text-2xl font-bold text-green-600">{publishedCount}</p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Published</p>
          </div>
          <div className="glass-card rounded-xl p-4 border border-border/80 text-center space-y-1">
            <p className="text-2xl font-bold text-amber-500">{draftCount}</p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Drafts</p>
          </div>
          <div className="glass-card rounded-xl p-4 border border-border/80 text-center space-y-1">
            <p className="text-2xl font-bold text-blue-500">0</p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Scheduled</p>
          </div>
          <div className="glass-card rounded-xl p-4 border border-border/80 text-center space-y-1">
            <p className="text-2xl font-bold text-slate-500">0</p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Total Views</p>
          </div>
        </div>
      )}

      {/* EDITOR MODE */}
      {editorMode === "edit" && (
        <form onSubmit={handleSavePost} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Core Fields */}
            <div className="glass-card rounded-xl p-6 border border-border/80 space-y-4">
              <h2 className="text-sm font-bold border-b pb-2">Post Content Editor</h2>

              <div className="space-y-2">
                <Label className="text-xs">Blog Title *</Label>
                <Input 
                  placeholder="e.g. Working Capital Efficiency and ESG Integration" 
                  value={postTitle}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Short URL Slug (Auto-generated) *</Label>
                <div className="flex gap-1.5 items-center">
                  <span className="text-[10px] text-muted-foreground shrink-0 select-none">/blog/</span>
                  <Input 
                    placeholder="url-slug" 
                    value={postSlug}
                    onChange={(e) => setPostSlug(e.target.value.replace(/\s+/g, "-"))}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Summary / Excerpt (Short introductory sentence)</Label>
                <Textarea 
                  placeholder="Summary text visible on the cards..." 
                  value={postSummary}
                  onChange={(e) => setPostSummary(e.target.value)}
                  rows={2}
                />
              </div>

              {/* Cover Image mock path */}
              <div className="space-y-2">
                <Label className="text-xs">Cover Image URL (Optional)</Label>
                <Input 
                  placeholder="https://images.unsplash.com/..." 
                  value={postCoverImage}
                  onChange={(e) => setPostCoverImage(e.target.value)}
                />
              </div>

              {/* Editor Textarea with Markdown toolbar */}
              <div className="space-y-2">
                <Label className="text-xs">Article Content *</Label>
                
                {/* Toolbar */}
                <div className="flex flex-wrap gap-1 border border-b-0 p-1 bg-muted/40 rounded-t-md">
                  <Button type="button" size="sm" variant="ghost" className="text-[10px] h-6 px-1.5 font-bold" onClick={() => insertMarkdown("bold")}>B</Button>
                  <Button type="button" size="sm" variant="ghost" className="text-[10px] h-6 px-1.5 italic" onClick={() => insertMarkdown("italic")}>I</Button>
                  <Button type="button" size="sm" variant="ghost" className="text-[10px] h-6 px-1.5" onClick={() => insertMarkdown("heading")}>H3</Button>
                  <Button type="button" size="sm" variant="ghost" className="text-[10px] h-6 px-1.5" onClick={() => insertMarkdown("bullet")}>List •</Button>
                  <Button type="button" size="sm" variant="ghost" className="text-[10px] h-6 px-1.5" onClick={() => insertMarkdown("number")}>1.</Button>
                  <Button type="button" size="sm" variant="ghost" className="text-[10px] h-6 px-1.5" onClick={() => insertMarkdown("quote")}>Quote</Button>
                  <Button type="button" size="sm" variant="ghost" className="text-[10px] h-6 px-1.5" onClick={() => insertMarkdown("link")}>Link</Button>
                  <Button type="button" size="sm" variant="ghost" className="text-[10px] h-6 px-1.5" onClick={() => insertMarkdown("image")}>Image</Button>
                </div>

                <Textarea 
                  id="content-editor-textarea"
                  placeholder="Write your insightful article here..." 
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  rows={14}
                  className="rounded-t-none border-t-0 font-mono text-xs"
                  required
                />
              </div>
            </div>

            {/* SEO configuration */}
            <div className="glass-card rounded-xl p-6 border border-border/80 space-y-4">
              <h2 className="text-sm font-bold border-b pb-2">SEO Configurations</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs">SEO Page Title</Label>
                  <Input 
                    placeholder="seoTitle" 
                    value={seoTitle} 
                    onChange={(e) => setSeoTitle(e.target.value)} 
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs">Meta Description</Label>
                  <Input 
                    placeholder="Short description for search spiders" 
                    value={metaDescription} 
                    onChange={(e) => setMetaDescription(e.target.value)} 
                  />
                </div>
              </div>
            </div>
          </div>

          {/* SIDE CONTROLS */}
          <div className="space-y-6">
            {/* Save parameters */}
            <div className="glass-card rounded-xl p-6 border border-border/80 space-y-4">
              <h2 className="text-sm font-bold border-b pb-2">Publish Settings</h2>
              
              <div className="space-y-2">
                <Label className="text-xs">Category</Label>
                <Select value={postCategory} onValueChange={setPostCategory}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Research Insights">Research Insights</SelectItem>
                    <SelectItem value="Academic Life">Academic Life</SelectItem>
                    <SelectItem value="Project Updates">Project Updates</SelectItem>
                    <SelectItem value="Conferences">Conferences & Presentation</SelectItem>
                    <SelectItem value="Commentary">Commentary</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Tags (comma-separated)</Label>
                <Input 
                  placeholder="e.g. ESG, Finance, MSU" 
                  value={postTags} 
                  onChange={(e) => setPostTags(e.target.value)} 
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Post Status</Label>
                <Select value={postStatus} onValueChange={(v: "Draft" | "Published") => setPostStatus(v)}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Draft">Draft</SelectItem>
                    <SelectItem value="Published">Published (Publicly Visible)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Privacy Visibility</Label>
                <Select value={postVisibility} onValueChange={(v: "Public" | "Connected Scholars Only" | "Private") => setPostVisibility(v)}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Public">Public (Everyone)</SelectItem>
                    <SelectItem value="Connected Scholars Only">Connected Scholars Only</SelectItem>
                    <SelectItem value="Private">Private (Admin only)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button type="submit" className="w-full h-10 font-bold text-xs">
                Save & Apply Post
              </Button>
            </div>

            {/* Related publications and projects */}
            <div className="glass-card rounded-xl p-6 border border-border/80 space-y-4">
              <h2 className="text-sm font-bold border-b pb-2">Academic Relations</h2>
              <div className="space-y-2">
                <Label className="text-xs">Related Publication</Label>
                <Select value={relatedPub} onValueChange={setRelatedPub}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {publications.map((pub: any) => (
                      <SelectItem key={pub.id} value={pub.id.toString()}>{pub.title.substring(0, 45)}...</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Related Project</Label>
                <Select value={relatedProj} onValueChange={setRelatedProj}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {projects.map((proj: any) => (
                      <SelectItem key={proj.id} value={proj.id.toString()}>{proj.title.substring(0, 45)}...</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Scholarivo Network tagging placeholder */}
            {featureSettings.allowNetworkTagging && (
              <div className="glass-card rounded-xl p-6 border border-border/80 space-y-4">
                <h2 className="text-sm font-bold border-b pb-2">Tag Network Scholars</h2>
                {connectedScholars.length > 0 ? (
                  <div className="space-y-2">
                    <Label className="text-xs">Connected Scholars</Label>
                    <Select 
                      value={selectedScholars[0] || "none"} 
                      onValueChange={(v) => {
                        if (v === "none") setSelectedScholars([]);
                        else setSelectedScholars([v]);
                      }}
                    >
                      <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        {connectedScholars.map((sch: any) => (
                          <SelectItem key={sch.id} value={sch.id}>{sch.fullName || sch.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground italic">No connected scholars available to tag.</p>
                )}
              </div>
            )}

            {/* AI Writing assistant placeholders */}
            <div className="glass-card rounded-xl p-6 border border-border/80 space-y-3 relative overflow-hidden">
              <div className="absolute top-2 right-2 bg-amber-500/10 text-amber-500 text-[8px] font-bold px-1.5 py-px border border-amber-500/20 rounded-full flex items-center gap-0.5 select-none">
                <Lock className="h-2 w-2" /> AI Provider Required
              </div>
              <h3 className="text-xs font-bold text-foreground/80 flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                AI Content Copilot
              </h3>
              <div className="grid grid-cols-1 gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" className="text-[10px] h-7 justify-start gap-1" onClick={() => handleAIClick("Outline")}>
                  Generate Blog Outline
                </Button>
                <Button type="button" variant="outline" size="sm" className="text-[10px] h-7 justify-start gap-1" onClick={() => handleAIClick("Improve")}>
                  Improve Writing
                </Button>
                <Button type="button" variant="outline" size="sm" className="text-[10px] h-7 justify-start gap-1" onClick={() => handleAIClick("Social Caption")}>
                  Create Social Captions
                </Button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* POSTS LISTING TABLE */}
      {editorMode === "list" && (
        <div className="glass-card rounded-xl border border-border/80 overflow-hidden bg-card">
          <div className="p-4 border-b border-border/80 flex items-center justify-between">
            <h2 className="text-sm font-bold">Manage Insight Posts</h2>
          </div>
          {blogPosts.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-muted/40 border-b border-border/60 text-muted-foreground uppercase text-[9px] tracking-wider">
                    <th className="p-3 font-semibold">Post Details</th>
                    <th className="p-3 font-semibold">Category</th>
                    <th className="p-3 font-semibold">Status</th>
                    <th className="p-3 font-semibold">Visibility</th>
                    <th className="p-3 font-semibold">Dates</th>
                    <th className="p-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {blogPosts.map((post) => (
                    <tr key={post.id} className="hover:bg-muted/5 transition-colors">
                      <td className="p-3 space-y-1">
                        <span className="font-semibold text-foreground block text-sm">{post.title}</span>
                        <span className="text-[10px] text-muted-foreground block">/blog/{post.slug}</span>
                      </td>
                      <td className="p-3">
                        <Badge variant="outline" className="text-[9px] font-normal">{post.category}</Badge>
                      </td>
                      <td className="p-3">
                        <Badge 
                          variant={post.status === "Published" ? "default" : "secondary"} 
                          className="text-[9px] cursor-pointer"
                          onClick={() => handleTogglePublish(post)}
                        >
                          {post.status}
                        </Badge>
                      </td>
                      <td className="p-3 text-muted-foreground text-[10px]">
                        {post.visibility}
                      </td>
                      <td className="p-3 text-[10px] text-muted-foreground space-y-0.5">
                        <span>Created: {new Date(post.createdAt).toLocaleDateString()}</span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex gap-1 justify-end">
                          <Link to={`/blog/${post.slug}`} target="_blank">
                            <Button size="icon" variant="ghost" className="h-7 w-7" title="Preview Public Post">
                              <Eye className="h-3.5 w-3.5 text-blue-600" />
                            </Button>
                          </Link>
                          <Button size="icon" variant="ghost" className="h-7 w-7" title="Edit Post" onClick={() => startEditPost(post)}>
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          {post.status === "Published" && (
                            <Button size="icon" variant="ghost" className="h-7 w-7" title="Share Post" onClick={() => handleTriggerShare(post)}>
                              <Share2 className="h-3.5 w-3.5 text-green-600" />
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-red-600 hover:text-red-700" title="Delete Post" onClick={() => handleDeletePost(post.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 text-center space-y-3">
              <PenTool className="h-10 w-10 text-muted-foreground mx-auto" />
              <p className="text-xs text-muted-foreground font-semibold">No blog posts found</p>
              <Button size="sm" onClick={startNewPost} className="text-xs h-8">
                Create First Post
              </Button>
            </div>
          )}
        </div>
      )}

      {/* SHARE DIALOG MODAL */}
      {sharingPost && (
        <Dialog open={sharingPost !== null} onOpenChange={() => setSharingPost(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-1.5 text-base">
                <Share2 className="h-4 w-4" /> Share Blog Post
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div>
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Title</p>
                <p className="text-sm font-semibold text-foreground">{sharingPost.title}</p>
              </div>

              <div>
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Clean Share URL</p>
                <Input value={`${getCanonicalScholarUrl(publicIdentity.publicSlug)}/blog/${sharingPost.slug}`} readOnly className="h-8 text-xs bg-muted/30" />
              </div>

              <div className="space-y-2 border-t pt-3">
                <p className="text-xs text-muted-foreground font-semibold mb-2">Share on Social Channels</p>
                
                {/* Clean URL templates */}
                {(() => {
                  const scholarName = scholarProfile.fullName || scholarProfile.name || "Scholar Profile";
                  const shareText = `${scholarName} on Scholarivo: ${sharingPost.title}`;
                  const postUrl = `${getCanonicalScholarUrl(publicIdentity.publicSlug)}/blog/${sharingPost.slug}`;
                  
                  const linkedinUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(postUrl)}`;
                  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(postUrl)}`;
                  const xUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(postUrl)}`;

                  return (
                    <div className="flex gap-2">
                      <a href={linkedinUrl} target="_blank" rel="noopener noreferrer" className="flex-1">
                        <Button className="w-full text-xs h-8 bg-[#0a66c2] hover:bg-[#0a66c2]/90 text-white font-semibold gap-1">
                          LinkedIn
                        </Button>
                      </a>
                      <a href={facebookUrl} target="_blank" rel="noopener noreferrer" className="flex-1">
                        <Button className="w-full text-xs h-8 bg-[#1877f2] hover:bg-[#1877f2]/90 text-white font-semibold gap-1">
                          Facebook
                        </Button>
                      </a>
                      <a href={xUrl} target="_blank" rel="noopener noreferrer" className="flex-1">
                        <Button className="w-full text-xs h-8 bg-black hover:bg-black/90 text-white font-semibold gap-1">
                          X (Twitter)
                        </Button>
                      </a>
                    </div>
                  );
                })()}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
