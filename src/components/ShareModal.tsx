import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { toPng } from "html-to-image";
import { Download, Link as LinkIcon, MessageCircle, QrCode, Share2, Sparkles } from "lucide-react";
import { ScholarivoLogo } from "@/components/ScholarivoLogo";
import { useScholarData } from "@/context/ScholarDataContext";
import { getCanonicalPublicProfileUrl } from "@/lib/publicRoutes";
import { VISIBILITY_LABELS, type VisibilityLevel } from "@/lib/scholarVisibility";
import { useProfileMedia } from "@/hooks/useProfileMedia";

export type ShareCardType = "citation" | "h-index" | "publication" | "award" | "project" | "citation-snapshot" | "custom" | "milestone";
export interface ShareCardData {
  title?: string;
  description?: string;
  subtitle?: string;
  year?: string | number;
  institution?: string;
  journal?: string;
  status?: string;
  citations?: number;
  hIndex?: number;
  i10Index?: number;
  publicUrl?: string;
  userProvided?: boolean;
}

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  type?: ShareCardType;
  data?: ShareCardData;
  visibility?: VisibilityLevel;
}

function LinkedInIcon() { return <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452z"/></svg>; }
function FacebookIcon() { return <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385z"/></svg>; }

const finite = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : undefined;

function resolveCard(type: ShareCardType, data: ShareCardData, metrics: any) {
  if (type === "citation" || type === "milestone") {
    const citations = finite(data.citations ?? metrics.googleScholarTotalCitations ?? metrics.totalCitations);
    return citations === undefined ? null : { eyebrow: "Citation milestone", title: `${citations.toLocaleString()} citations`, subtitle: data.subtitle || `h-index ${finite(data.hIndex ?? metrics.googleScholarHIndex ?? metrics.hIndex) ?? "—"} · i10-index ${finite(data.i10Index ?? metrics.googleScholarI10Index ?? metrics.i10Index) ?? "—"}` };
  }
  if (type === "h-index") { const value = finite(data.hIndex ?? metrics.googleScholarHIndex ?? metrics.hIndex); return value === undefined ? null : { eyebrow: "Research milestone", title: `h-index ${value}`, subtitle: data.subtitle || "Scholarivo research profile" }; }
  if (type === "citation-snapshot") { const citations = finite(data.citations ?? metrics.googleScholarTotalCitations ?? metrics.totalCitations); return citations === undefined ? null : { eyebrow: "Citation snapshot", title: `${citations.toLocaleString()} citations`, subtitle: `h-index ${finite(data.hIndex ?? metrics.hIndex) ?? "—"} · i10-index ${finite(data.i10Index ?? metrics.i10Index) ?? "—"}` }; }
  if (type === "publication") return data.title ? { eyebrow: "Publication", title: data.title, subtitle: [data.journal, data.year].filter(Boolean).join(" · ") || data.description || "" } : null;
  if (type === "award") return data.title ? { eyebrow: "Award and recognition", title: data.title, subtitle: [data.institution, data.year].filter(Boolean).join(" · ") || data.description || "" } : null;
  if (type === "project") return data.title ? { eyebrow: "Research project", title: data.title, subtitle: [data.status, data.year].filter(Boolean).join(" · ") || data.description || "" } : null;
  if (type === "custom") return data.title?.trim() ? { eyebrow: data.userProvided ? "Scholar-provided announcement" : "Custom achievement", title: data.title.trim(), subtitle: data.description?.trim() || "" } : null;
  return null;
}

function ShareCard({ variant, cardRef, card, name, institution, photoUrl, publicUrl }: { variant: "vertical" | "horizontal"; cardRef: React.RefObject<HTMLDivElement | null>; card: NonNullable<ReturnType<typeof resolveCard>>; name: string; institution: string; photoUrl: string | null; publicUrl: string }) {
  const vertical = variant === "vertical";
  const initials = name.split(" ").map(part => part[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return <div ref={cardRef} data-share-card={variant} className={`${vertical ? "h-[480px] w-[270px] flex-col p-7 text-center" : "h-[315px] w-[600px] flex-row p-10 text-left"} relative flex overflow-hidden rounded-2xl bg-gradient-to-br from-[#071A3D] via-[#0B2D63] to-[#1554A0] text-white shadow-xl`}>
    <div className="absolute inset-0 opacity-10" style={{ backgroundImage: "radial-gradient(circle at 50% 50%, white 1px, transparent 1px)", backgroundSize: "20px 20px" }}/>
    <div className={`relative z-10 flex min-w-0 flex-1 ${vertical ? "flex-col items-center" : "items-center gap-10"}`}>
      <div className={`${vertical ? "h-24 w-24" : "h-28 w-28"} flex shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-white/30 bg-white/15`}>{photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover"/> : <span className="text-2xl font-black">{initials}</span>}</div>
      <div className={`${vertical ? "mt-8" : "flex-1"} min-w-0`}><p className="text-[11px] font-black uppercase tracking-[0.2em] text-blue-200">{card.eyebrow}</p><h2 className={`${vertical ? "mt-3 text-3xl" : "mt-4 text-4xl"} break-words font-black leading-tight`}>{card.title}</h2>{card.subtitle && <p className="mt-4 text-sm leading-6 text-blue-100">{card.subtitle}</p>}<div className={`${vertical ? "mt-8" : "mt-7"} flex items-center ${vertical ? "justify-center" : "justify-start"} gap-3`}><ScholarivoLogo size="sm" showText showByline={false}/></div></div>
    </div>
    <div className={`relative z-10 ${vertical ? "mt-auto" : "absolute bottom-8 left-10 right-10"} border-t border-white/20 pt-4`}><p className="font-bold">{name}</p>{institution && <p className="mt-1 text-xs text-blue-200">{institution}</p>}<p className="mt-1 truncate text-[10px] text-white/55">{publicUrl}</p></div>
  </div>;
}

export function ShareModal({ open, onClose, title = "Share Milestone", type = "citation", data = {}, visibility = "public" }: ShareModalProps) {
  const { scholarProfile, researchMetrics } = useScholarData();
  const { photoDataUrl } = useProfileMedia();
  const [tab, setTab] = useState<"vertical" | "horizontal">("vertical");
  const [showFallback, setShowFallback] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [networkShareConfirmed, setNetworkShareConfirmed] = useState(false);
  const verticalRef = useRef<HTMLDivElement>(null);
  const horizontalRef = useRef<HTMLDivElement>(null);
  const publicUrl = data.publicUrl || getCanonicalPublicProfileUrl();
  const card = resolveCard(type, data, researchMetrics);
  const name = scholarProfile.fullName || scholarProfile.name || "Scholar profile";
  const institution = scholarProfile.affiliation || "";
  const photoUrl = photoDataUrl;
  const restricted = visibility !== "public"; const sharingBlocked = visibility === "private" || (visibility === "network" && !networkShareConfirmed);
  useEffect(() => { let active = true; void QRCode.toDataURL(publicUrl, { width: 220, margin: 2, errorCorrectionLevel: "M" }).then(value => { if (active) setQrDataUrl(value); }); return () => { active = false; }; }, [publicUrl]);

  const handleCopyLink = async () => { try { await navigator.clipboard.writeText(publicUrl); toast.success("Public profile link copied."); } catch { setShowFallback(true); toast.error("Copy this public link manually."); } };
  const handleLinkedIn = () => { window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(publicUrl)}`, "_blank", "noopener,noreferrer"); };
  const handleFacebook = () => { window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(publicUrl)}`, "_blank", "noopener,noreferrer"); };
  const handleWhatsApp = () => { window.open(`https://wa.me/?text=${encodeURIComponent(`View this Scholarivo profile: ${publicUrl}`)}`, "_blank", "noopener,noreferrer"); };
  const handleDownload = async () => { const node = tab === "vertical" ? verticalRef.current : horizontalRef.current; if (!node || !card) return; try { const dataUrl = await toPng(node, { pixelRatio: tab === "vertical" ? 4 : 2, cacheBust: true, backgroundColor: "#071A3D" }); const link = document.createElement("a"); link.download = `scholarivo-${type}-${tab}.png`; link.href = dataUrl; link.click(); toast.success(`${tab === "vertical" ? "Vertical" : "Horizontal"} card downloaded.`); } catch { toast.error("Failed to download card. Please try again."); } };

  return <Dialog open={open} onOpenChange={onClose}><DialogContent className="max-h-[95vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle className="flex items-center gap-2"><Share2 className="h-5 w-5 text-primary"/>{title}</DialogTitle><DialogDescription>Preview and share a card generated from the current scholar profile data.</DialogDescription></DialogHeader>
    {restricted && <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><p className="font-semibold">This card contains information not visible to the general public.</p><p className="mt-1">Audience: {VISIBILITY_LABELS[visibility]}. {visibility === "network" ? "The canonical profile link requires the viewer to sign in before this information becomes visible." : "Private information cannot be shared from Scholarivo."}</p><div className="mt-3 flex flex-wrap gap-2">{visibility === "network" && <Button type="button" size="sm" variant="outline" onClick={() => setNetworkShareConfirmed(true)}>Use sign-in-required canonical link</Button>}<Button type="button" size="sm" variant="outline" onClick={onClose}>Remove restricted information</Button><Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel sharing</Button></div></div>}
    {!card ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"><p className="font-semibold">This share card is incomplete.</p><p className="mt-1">Choose or enter the required real content before previewing, downloading, or sharing it.</p></div> : <Tabs value={tab} onValueChange={value => setTab(value as "vertical" | "horizontal")}><TabsList className="w-full"><TabsTrigger value="vertical" className="flex-1">Vertical · 1080 × 1920</TabsTrigger><TabsTrigger value="horizontal" className="flex-1">Horizontal · 1200 × 630</TabsTrigger></TabsList><TabsContent value="vertical" className="mt-4"><div className="flex justify-center overflow-x-auto"><ShareCard variant="vertical" cardRef={verticalRef} card={card} name={name} institution={institution} photoUrl={photoUrl} publicUrl={publicUrl}/></div></TabsContent><TabsContent value="horizontal" className="mt-4"><div className="flex justify-center overflow-x-auto"><div className="origin-top scale-[0.75] sm:scale-100"><ShareCard variant="horizontal" cardRef={horizontalRef} card={card} name={name} institution={institution} photoUrl={photoUrl} publicUrl={publicUrl}/></div></div></TabsContent></Tabs>}
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3"><Button variant="outline" onClick={handleLinkedIn} disabled={!card || sharingBlocked}><LinkedInIcon/><span className="ml-2">LinkedIn</span></Button><Button variant="outline" onClick={handleFacebook} disabled={!card || sharingBlocked}><FacebookIcon/><span className="ml-2">Facebook</span></Button><Button variant="outline" onClick={handleWhatsApp} disabled={!card || sharingBlocked}><MessageCircle className="mr-2 h-4 w-4"/>WhatsApp</Button><Button variant="outline" onClick={handleDownload} disabled={!card || sharingBlocked}><Download className="mr-2 h-4 w-4"/>Download PNG</Button><Button variant="outline" onClick={handleCopyLink} disabled={sharingBlocked}><LinkIcon className="mr-2 h-4 w-4"/>Copy Link</Button><Button variant="outline" onClick={() => setShowQr(value => !value)} disabled={sharingBlocked}><QrCode className="mr-2 h-4 w-4"/>QR Code</Button></div>
    {showQr && <div className="flex justify-center rounded-lg border bg-white p-3">{qrDataUrl ? <img src={qrDataUrl} alt={`QR code for ${publicUrl}`} className="h-44 w-44"/> : <QrCode className="h-12 w-12 text-muted-foreground"/>}</div>}
    {showFallback && <div className="space-y-2 rounded-lg border bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Copy this public link manually.</p><Input readOnly value={publicUrl} onFocus={event => event.target.select()}/></div>}
    <Button disabled variant="secondary" className="w-full"><Sparkles className="mr-2 h-4 w-4"/>AI Generate — Coming Soon</Button>
  </DialogContent></Dialog>;
}
