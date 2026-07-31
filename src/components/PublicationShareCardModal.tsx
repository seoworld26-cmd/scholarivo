import { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Download, Sparkles, Info, Upload, X, Megaphone, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import * as htmlToImage from "html-to-image";
import { useScholarData } from "@/context/ScholarDataContext";
import { getCanonicalPublicProfileUrl } from "@/lib/publicRoutes";

interface PublicationShareCardModalProps {
  open: boolean;
  onClose: () => void;
  publication: {
    title: string;
    authors: string;
    journal: string;
    year: number;
    quartile?: string;
    indexing?: string;
    doi?: string;
    citations?: number;
    researchArea?: string;
    keywords?: string[];
    abstract?: string;
  };
}

const CARD_STYLES = [
  "Professional",
  "Modern Academic",
  "Dark Premium",
  "Minimal",
  "LinkedIn Style",
  "Conference Style",
];

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" xmlns="http://www.w3.org/2000/svg">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" xmlns="http://www.w3.org/2000/svg">
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
    </svg>
  );
}

export function PublicationShareCardModal({ open, onClose, publication }: PublicationShareCardModalProps) {
  const { scholarProfile } = useScholarData();
  const verticalCardRef = useRef<HTMLDivElement>(null);
  const horizontalCardRef = useRef<HTMLDivElement>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [selectedStyle, setSelectedStyle] = useState("Professional");
  const [aiPrompt, setAiPrompt] = useState("");
  const [secondImage, setSecondImage] = useState<string | null>(null);
  const secondImageInputRef = useRef<HTMLInputElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (open) {
      setTimeout(() => setMounted(true), 100);
    } else {
      setMounted(false);
    }
  }, [open]);

  const scholarName = scholarProfile.name || "Dr. James";
  const keywords = publication.keywords?.slice(0, 4) || [];

  const handleDownloadVertical = async () => {
    if (!verticalCardRef.current || !mounted) {
      toast.error("Please wait for the card to load");
      return;
    }
    try {
      const dataUrl = await htmlToImage.toPng(verticalCardRef.current, {
        quality: 1,
        pixelRatio: 2,
        width: 1080,
        height: 1920,
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `scholarivo-publication-announcement-vertical-${publication.year}.png`;
      a.click();
      toast.success("Vertical announcement card downloaded!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to download card. Please try again.");
    }
  };

  const handleDownloadHorizontal = async () => {
    if (!horizontalCardRef.current || !mounted) {
      toast.error("Please wait for the card to load");
      return;
    }
    try {
      const dataUrl = await htmlToImage.toPng(horizontalCardRef.current, {
        quality: 1,
        pixelRatio: 2,
        width: 1200,
        height: 630,
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `scholarivo-publication-announcement-horizontal-${publication.year}.png`;
      a.click();
      toast.success("Horizontal announcement card downloaded!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to download card. Please try again.");
    }
  };


  const handleShareLinkedIn = () => {
    const url = publication.doi ? `https://doi.org/${String(publication.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")}` : getCanonicalPublicProfileUrl();
    const shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
    window.open(shareUrl, "_blank", "width=600,height=400");
  };

  const handleShareFacebook = () => {
    const url = publication.doi ? `https://doi.org/${String(publication.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")}` : getCanonicalPublicProfileUrl();
    const shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
    window.open(shareUrl, "_blank", "width=600,height=400");
  };

  const handleSecondImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSecondImage(reader.result as string);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleGenerateAI = () => {
    setAiModalOpen(true);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="max-w-5xl max-h-[95vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Megaphone className="h-5 w-5" />
              Announce Publication
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 pt-4">
            {/* Vertical Card */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">Vertical Card</h3>
                  <p className="text-xs text-muted-foreground">1080 x 1920 · WhatsApp Status, Instagram Story</p>
                </div>
              </div>
              {/* Scaled preview container */}
              <div className="flex justify-center">
                <div
                  className="relative rounded-xl overflow-hidden shadow-2xl"
                  style={{
                    width: "240px",
                    height: "426px",
                  }}
                >
                  {/* Actual card for export - rendered at full size but scaled visually */}
                  <div
                    ref={verticalCardRef}
                    className="absolute inset-0"
                    style={{
                      width: "1080px",
                      height: "1920px",
                      transform: "scale(0.222)",
                      transformOrigin: "top left",
                      background: "linear-gradient(135deg, #0f172a 0%, #1e3a5f 50%, #0ea5e9 100%)",
                    }}
                  >
                    {/* Background pattern */}
                    <div
                      className="absolute inset-0 opacity-10"
                      style={{
                        backgroundImage: "radial-gradient(circle at 50% 50%, white 1.5px, transparent 1.5px)",
                        backgroundSize: "30px 30px",
                      }}
                    />

                    {/* Content */}
                    <div className="relative h-full flex flex-col p-16 text-white">
                      {/* Top: Logo */}
                      <div className="flex items-center gap-4 mb-6">
                        <div className="w-14 h-14 rounded-xl bg-white/20 flex items-center justify-center">
                          <span className="text-2xl font-bold">S</span>
                        </div>
                        <span className="text-3xl font-bold tracking-tight">Scholarivo</span>
                      </div>

                      {/* Tagline - larger and more prominent */}
                      <div className="mb-8">
                        <div className="inline-flex items-center gap-2 bg-cyan-500/30 text-cyan-100 text-2xl font-bold px-8 py-3 rounded-full border border-cyan-400/40">
                          <span className="w-2.5 h-2.5 bg-cyan-300 rounded-full animate-pulse" />
                          New Research Publication
                        </div>
                      </div>

                      {/* Main content */}
                      <div className="flex-1 space-y-5">
                        {/* Badges */}
                        <div className="flex flex-wrap gap-3">
                          {publication.quartile && (
                            <span className="rounded-lg px-4 py-2 text-lg font-bold" style={{ backgroundColor: `var(--quartile-${publication.quartile.toLowerCase()}-bg)`, color: `var(--quartile-${publication.quartile.toLowerCase()}-text)` }}>{publication.quartile}</span>
                          )}
                          {publication.indexing && (
                            <span className="px-4 py-2 bg-white/20 rounded-lg text-lg font-medium">{publication.indexing}</span>
                          )}
                          {publication.researchArea && (
                            <span className="px-4 py-2 bg-cyan-400/30 rounded-lg text-lg font-medium">{publication.researchArea}</span>
                          )}
                        </div>

                        {/* Title with line clamping */}
                        <h2 className="text-3xl font-bold leading-tight" style={{
                          display: "-webkit-box",
                          WebkitLineClamp: 4,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                          maxWidth: "95%"
                        }}>
                          {publication.title}
                        </h2>

                        {/* Journal and year */}
                        <p className="text-2xl opacity-80">{publication.journal} · {publication.year}</p>

                        {/* Authors */}
                        <p className="text-xl opacity-70">{publication.authors}</p>

                        {/* Abstract snippet for vertical card */}
                        {publication.abstract && (
                          <p className="text-lg opacity-85 leading-relaxed italic border-l-4 border-cyan-400/50 pl-4 my-3 text-white/90" style={{
                            display: "-webkit-box",
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden"
                          }}>
                            "{publication.abstract.replace(/<[^>]+>/g, "")}"
                          </p>
                        )}

                        {/* Keywords chips - vertical only */}
                        {keywords.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-4">
                            {keywords.slice(0, 3).map((kw) => (
                              <span key={kw} className="px-3 py-1 bg-white/10 rounded-full text-sm text-white/90">
                                {kw}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* DOI */}
                        {publication.doi && (
                          <p className="text-lg opacity-50 font-mono mt-2">doi: {publication.doi}</p>
                        )}

                        {/* Citations */}
                        {(publication.citations ?? 0) > 0 && (
                          <p className="text-lg opacity-60">{publication.citations} citations</p>
                        )}
                      </div>

                      {/* Bottom section: Read button and Scholar info */}
                      <div className="mt-auto pt-6 flex items-center justify-between border-t border-white/20">
                        {/* Scholar info */}
                        <div className="flex items-center gap-4">
                          <div className="w-16 h-16 rounded-full bg-white/20 flex items-center justify-center">
                            <span className="text-2xl font-bold">{scholarName.slice(0, 2)}</span>
                          </div>
                          <div>
                            <p className="text-2xl font-medium">{scholarName}</p>
                            <p className="text-lg opacity-60">scholarivo.com</p>
                          </div>
                        </div>

                        {/* Read button - positioned bottom-right */}
                        <div className="px-6 py-3 bg-white text-slate-900 rounded-full font-semibold text-lg flex items-center gap-2 shadow-lg">
                          Read <ExternalLink className="w-5 h-5" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <Button variant="outline" size="sm" className="w-full gap-2" onClick={handleDownloadVertical}>
                <Download className="h-4 w-4" /> Download Vertical
              </Button>
            </div>

            {/* Horizontal Card */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">Horizontal Card</h3>
                  <p className="text-xs text-muted-foreground">1200 x 630 · LinkedIn, Facebook, X</p>
                </div>
              </div>
              {/* Scaled preview container */}
              <div className="flex justify-center">
                <div
                  className="relative rounded-xl overflow-hidden shadow-2xl max-w-full"
                  style={{
                    width: "320px",
                    height: "168px",
                  }}
                >
                  {/* Actual card for export */}
                  <div
                    ref={horizontalCardRef}
                    className="absolute inset-0"
                    style={{
                      width: "1200px",
                      height: "630px",
                      transform: "scale(0.267)",
                      transformOrigin: "top left",
                      background: "linear-gradient(135deg, #0f172a 0%, #1e3a5f 50%, #0ea5e9 100%)",
                    }}
                  >
                    {/* Background pattern */}
                    <div
                      className="absolute inset-0 opacity-10"
                      style={{
                        backgroundImage: "radial-gradient(circle at 50% 50%, white 1.5px, transparent 1.5px)",
                        backgroundSize: "30px 30px",
                      }}
                    />

                    {/* Content */}
                    <div className="relative h-full flex p-10 text-white">
                      {/* Left side */}
                      <div className="flex-1 pr-6 flex flex-col justify-between">
                        <div>
                          {/* Logo */}
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
                              <span className="text-lg font-bold">S</span>
                            </div>
                            <span className="text-2xl font-bold tracking-tight">Scholarivo</span>
                          </div>

                          {/* Tagline - larger */}
                          <div className="inline-flex items-center gap-2 bg-cyan-500/30 text-cyan-100 text-lg font-bold px-5 py-1.5 rounded-full border border-cyan-400/40 mb-3 w-fit">
                            New Research Publication
                          </div>

                          {/* Title with line clamping */}
                          <h2 className="text-2xl font-bold leading-tight mb-2" style={{
                            display: "-webkit-box",
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                            maxWidth: "720px"
                          }}>
                            {publication.title}
                          </h2>

                          {/* Journal */}
                          <p className="text-base opacity-80 mb-2">{publication.journal} · {publication.year}</p>

                          {/* Badges */}
                          <div className="flex flex-wrap gap-2 mb-2">
                            {publication.quartile && (
                              <span className="rounded px-3 py-1 text-sm font-bold" style={{ backgroundColor: `var(--quartile-${publication.quartile.toLowerCase()}-bg)`, color: `var(--quartile-${publication.quartile.toLowerCase()}-text)` }}>{publication.quartile}</span>
                            )}
                            {publication.indexing && (
                              <span className="px-3 py-1 bg-white/20 rounded text-sm font-medium">{publication.indexing}</span>
                            )}
                            {publication.researchArea && (
                              <span className="px-3 py-1 bg-cyan-400/30 rounded text-sm font-medium">{publication.researchArea}</span>
                            )}
                          </div>

                          {/* DOI */}
                          {publication.doi && (
                            <p className="text-sm opacity-50 font-mono">doi: {publication.doi}</p>
                          )}
                        </div>

                        {/* Read button - positioned bottom-right */}
                        <div className="flex justify-end pt-2">
                          <div className="px-5 py-2.5 bg-white text-slate-900 rounded-full font-semibold text-sm flex items-center gap-2 shadow-lg">
                            Read <ExternalLink className="w-4 h-4" />
                          </div>
                        </div>
                      </div>

                      {/* Right side: Scholar */}
                      <div className="w-44 flex flex-col items-center justify-center text-center pl-4 border-l border-white/20">
                        <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center mb-3">
                          <span className="text-2xl font-bold">{scholarName.slice(0, 2)}</span>
                        </div>
                        <p className="text-lg font-medium">{scholarName}</p>
                        <p className="text-sm opacity-60">scholarivo.com</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <Button variant="outline" size="sm" className="w-full gap-2" onClick={handleDownloadHorizontal}>
                <Download className="h-4 w-4" /> Download Horizontal
              </Button>
            </div>
          </div>

          {/* Action buttons - copy link removed */}
          <div className="flex flex-wrap gap-2 pt-4 border-t border-border justify-end">
            <Button variant="outline" size="sm" className="gap-2 justify-center" onClick={handleShareLinkedIn}>
              <LinkedInIcon /> LinkedIn
            </Button>
            <Button variant="outline" size="sm" className="gap-2 justify-center" onClick={handleShareFacebook}>
              <FacebookIcon /> Facebook
            </Button>
            <Button variant="outline" size="sm" className="gap-2 justify-center" onClick={handleGenerateAI}>
              <Sparkles className="h-4 w-4 text-primary" /> Generate with AI
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* AI Generation Modal */}
      <Dialog open={aiModalOpen} onOpenChange={setAiModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Generate Creative Announcement Card with AI
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {/* Preview placeholder */}
            <div className="rounded-xl border border-border bg-muted/30 p-4 h-40 flex items-center justify-center">
              <p className="text-sm text-muted-foreground">Selected announcement card preview</p>
            </div>

            {/* Second image upload */}
            <div className="space-y-2">
              <Label className="text-xs">Add Second Image (Optional)</Label>
              <input
                ref={secondImageInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                className="hidden"
                onChange={handleSecondImageSelect}
              />
              {secondImage ? (
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
                  <img src={secondImage} alt="Second" className="w-16 h-16 object-cover rounded-lg" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">Custom image</p>
                  </div>
                  <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => setSecondImage(null)}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div
                  className="border-2 border-dashed border-border rounded-lg p-4 text-center text-sm text-muted-foreground cursor-pointer hover:bg-muted/40 transition-colors"
                  onClick={() => secondImageInputRef.current?.click()}
                >
                  <Upload className="h-5 w-5 mx-auto mb-1" />
                  <p>Upload image</p>
                </div>
              )}
            </div>

            {/* Prompt */}
            <div className="space-y-2">
              <Label>Prompt</Label>
              <Textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe the style you want..."
                rows={3}
              />
            </div>

            {/* Style presets */}
            <div className="space-y-2">
              <Label>Style Preset</Label>
              <div className="flex flex-wrap gap-2">
                {CARD_STYLES.map((style) => (
                  <Badge
                    key={style}
                    variant={selectedStyle === style ? "default" : "outline"}
                    className="cursor-pointer hover:bg-primary/10 transition-colors"
                    onClick={() => setSelectedStyle(style)}
                  >
                    {style}
                  </Badge>
                ))}
              </div>
            </div>

            {/* Info */}
            <div className="flex items-start gap-2 rounded-lg bg-muted/50 border border-border p-3">
              <Info className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
              <p className="text-xs text-muted-foreground">
                AI image generation will be enabled in your selected plan.
              </p>
            </div>

            <Button className="w-full gap-2" onClick={() => toast.info("AI image generation will be enabled in your selected plan.")}>
              <Sparkles className="h-4 w-4" /> Generate
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
