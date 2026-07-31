import { ShareModal } from "@/components/ShareModal";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Share2, Trophy } from "lucide-react";
import { useScholarData } from "@/context/ScholarDataContext";

export function PublicAwards() {
  const { awards } = useScholarData();
  const [shareAward, setShareAward] = useState<any | null>(null);

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 box-border">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Awards & Recognition</h1>
        <p className="text-muted-foreground mt-2">Academic honors and professional recognition</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {awards.map((award, i) => (
          <div
            key={award.id}
            className="glass-card hover-lift rounded-xl p-6 space-y-4 animate-fade-in-up"
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#fcf8ee] dark:bg-[#2c2415] border border-[#e8d2a7] dark:border-[#524125] flex items-center justify-center shrink-0">
                <Trophy className="h-6 w-6 text-[#b89047] dark:text-[#dcae5f]" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base leading-snug">{award.title}</h3>
                <p className="text-sm text-primary font-medium mt-0.5">{award.institution}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{award.year}</p>
              </div>
            </div>

            <p className="text-sm text-muted-foreground">{award.description}</p>

            <Button
              size="sm"
              variant="ghost"
              className="gap-1.5"
              onClick={() => setShareAward(award)}
            >
              <Share2 className="h-3.5 w-3.5" />
              Share Award
            </Button>
          </div>
        ))}
      </div>

      <ShareModal open={Boolean(shareAward)} onClose={() => setShareAward(null)} title="Share Award" type="award" data={shareAward ? { title: shareAward.title || shareAward.name, description: shareAward.description, institution: shareAward.institution || shareAward.issuer || shareAward.awardingBody, year: shareAward.year || shareAward.awardDate } : {}} />
    </div>
  );
}
