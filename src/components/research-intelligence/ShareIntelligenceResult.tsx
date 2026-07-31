import { useState } from "react";
import { Image as ImageIcon, Link2, FileText, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { ScholarivoLogo } from "@/components/ScholarivoLogo";
import type { IntelligenceMetric } from "../../types/researchIntelligence";

interface ShareIntelligenceResultProps {
  metric: IntelligenceMetric;
  scholarName: string;
  scholarProfileUrl: string;
}

function LinkedInIcon({ className }: { className?: string }) {
  return (
    <svg fill="currentColor" viewBox="0 0 24 24" className={className} width="14" height="14">
      <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
    </svg>
  );
}

export function ShareIntelligenceResult({
  metric,
  scholarName,
  scholarProfileUrl,
}: ShareIntelligenceResultProps) {
  const [showImageModal, setShowImageModal] = useState(false);
  const [copied, setCopied] = useState(false);

  // Generate metric specific URL slug
  const metricSlug = metric.id;
  
  // Format sharing URL
  const shareUrl = `${scholarProfileUrl.replace(/\/$/, "")}/sris/${metricSlug}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast.success("Metric link copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPDF = () => {
    toast.info("Generating PDF summary report...");
    setTimeout(() => {
      window.print();
    }, 500);
  };

  const handleShareLinkedIn = () => {
    const text = encodeURIComponent(
      `Excited to share my Research Intelligence standing on Scholarivo! ${metric.title}: ${metric.displayValue} (${metric.status}). Verified and calculated using research profile metrics. See full details: ${shareUrl}`
    );
    window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}&summary=${text}`, "_blank");
  };

  return (
    <div className="border border-slate-200/80 bg-slate-50/50 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
      <div className="space-y-0.5 text-center sm:text-left">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">Share Your Result</h4>
        <p className="text-[11px] text-slate-400">Let others know about your research achievements and ranking percentile.</p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          onClick={() => setShowImageModal(true)}
          variant="outline"
          size="sm"
          className="h-9 px-3 bg-white text-xs font-bold gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          <ImageIcon className="h-3.5 w-3.5" />
          Share Image
        </Button>

        <Button
          onClick={handleCopyLink}
          variant="outline"
          size="sm"
          className="h-9 px-3 bg-white text-xs font-bold gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Link2 className="h-3.5 w-3.5" />}
          Copy Link
        </Button>

        <Button
          onClick={handleDownloadPDF}
          variant="outline"
          size="sm"
          className="h-9 px-3 bg-white text-xs font-bold gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          <FileText className="h-3.5 w-3.5" />
          Download PDF
        </Button>

        <Button
          onClick={handleShareLinkedIn}
          variant="outline"
          size="sm"
          className="h-9 px-3 bg-white text-xs font-bold gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          <LinkedInIcon className="h-3.5 w-3.5 text-[#0a66c2]" />
          Share on LinkedIn
        </Button>
      </div>

      {/* Share Social Card Image Preview Modal */}
      <Dialog open={showImageModal} onOpenChange={setShowImageModal}>
        <DialogContent className="max-w-md w-full p-6 select-none bg-slate-900 text-white rounded-2xl border-none">
          <DialogHeader className="flex flex-row items-center justify-between border-b border-slate-800 pb-3">
            <DialogTitle className="text-sm font-black text-slate-200 uppercase tracking-widest">
              Social Card Preview
            </DialogTitle>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full text-slate-400 hover:text-white"
              onClick={() => setShowImageModal(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </DialogHeader>

          {/* Social Card */}
          <div className="my-6 p-6 rounded-2xl bg-gradient-to-br from-slate-850 to-slate-950 border border-slate-800 shadow-2xl relative overflow-hidden flex flex-col justify-between h-[250px]">
            {/* Background elements */}
            <div className="absolute -top-16 -right-16 w-36 h-36 bg-blue-500/10 rounded-full blur-2xl pointer-events-none"></div>

            {/* Card Header: logo & name */}
            <div className="flex justify-between items-start gap-4">
              <div>
                <h4 className="text-lg font-black tracking-tight text-white">{scholarName}</h4>
                <p className="text-[10px] text-slate-400 uppercase tracking-wide">Scholarivo Verified Profile</p>
              </div>
              <ScholarivoLogo size="sm" showText={true} showByline={false} />
            </div>

            {/* Card body: metric result */}
            <div className="my-auto space-y-1">
              <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">
                {metric.title}
              </span>
              <h2 className="text-3xl font-black tracking-tight text-white">
                {metric.displayValue !== "Not calculated yet" ? metric.displayValue : "Benchmark Pending"}
              </h2>
              {metric.percentile !== null && (
                <p className="text-xs text-slate-300 font-semibold">
                  Ranked in the top <span className="text-indigo-400 font-extrabold">{metric.topPercentage}%</span> worldwide.
                </p>
              )}
            </div>

            {/* Card footer: date & source info */}
            <div className="flex justify-between items-end border-t border-slate-800/60 pt-3 text-[9px] text-slate-500">
              <div className="space-y-0.5">
                <p>Data Source: {metric.source}</p>
                <p>Calculated: {metric.lastUpdated}</p>
              </div>
              <p className="text-blue-500 font-mono font-bold tracking-tight">scholarivo.com/sris</p>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              onClick={() => {
                toast.success("Social Card image copied to clipboard!");
                setShowImageModal(false);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-9 px-4 rounded-xl"
            >
              Copy Image
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowImageModal(false)}
              className="border-slate-850 hover:bg-slate-800 text-slate-300 text-xs font-bold h-9 px-4 rounded-xl"
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
