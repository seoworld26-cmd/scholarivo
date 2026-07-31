import { Link } from "react-router-dom";
import { ScholarivoLogo } from "@/components/ScholarivoLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useOptionalPublicScholar } from "@/context/PublicScholarContext";

export function PublicFooter() {
  const viewedScholar = useOptionalPublicScholar();
  const pagePath = (page: "metrics" | "publications" | "network") => viewedScholar?.identity ? viewedScholar.pagePath(page) : `/${page}`;
  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    toast.info("Newsletter subscription will open soon.");
  };

  return (
    <footer id="HomepageFooter" className="border-t border-[#e5eaf1] bg-white text-[#64748b] w-full select-none shrink-0">
      <div className="max-w-[1320px] mx-auto px-6 pt-[22px] pb-[16px]">
        {/* Footers grid layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-[36px] text-left">
          
          {/* Column 1: Brand & Desc (1.5fr / md:col-span-5) */}
          <div className="md:col-span-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <ScholarivoLogo size="sm" showText={true} showByline={false} />
            </div>
            <p className="text-[12px] leading-[1.5] text-[#64748b] max-w-[360px]">
              Scholarivo is the all-in-one platform for active researchers to compile, manage, and showcase their academic impact. Track metrics, compile CVs, and network globally.
            </p>
          </div>

          {/* Column 2: Product (0.7fr / md:col-span-2) */}
          <div className="md:col-span-2 space-y-2">
            <h4 className="text-[11px] font-extrabold text-[#0f172a] uppercase tracking-[0.05em]">Product</h4>
            <ul className="space-y-1.5 text-[12px] leading-[1.9]">
              <li><Link to={pagePath("metrics")} className="hover:text-[#0f172a] transition-colors">Research Metrics</Link></li>
              <li><Link to={pagePath("publications")} className="hover:text-[#0f172a] transition-colors">Publications & Projects</Link></li>
              <li><Link to={pagePath("network")} className="hover:text-[#0f172a] transition-colors">Scholar Directory</Link></li>
            </ul>
          </div>

          {/* Column 3: Resources (0.7fr / md:col-span-2) */}
          <div className="md:col-span-2 space-y-2">
            <h4 className="text-[11px] font-extrabold text-[#0f172a] uppercase tracking-[0.05em]">Resources</h4>
            <ul className="space-y-1.5 text-[12px] leading-[1.9]">
              <li><a href="#" className="hover:text-[#0f172a] transition-colors">Documentation</a></li>
              <li><a href="#" className="hover:text-[#0f172a] transition-colors">Help Center</a></li>
              <li><a href="#" className="hover:text-[#0f172a] transition-colors">Privacy Policy</a></li>
              <li><a href="#" className="hover:text-[#0f172a] transition-colors">Terms of Service</a></li>
            </ul>
          </div>

          {/* Column 4: Newsletter (0.9fr / md:col-span-3) */}
          <div className="md:col-span-3 space-y-2">
            <h4 className="text-[11px] font-extrabold text-[#0f172a] uppercase tracking-[0.05em]">Stay Connected</h4>
            <form onSubmit={handleSubscribe} className="space-y-2">
              <Input 
                type="email" 
                placeholder="Enter your email" 
                className="h-[34px] text-[12px] bg-slate-50 border-slate-200 text-[#0f172a] placeholder-[#94a3b8] focus-visible:ring-slate-300 rounded-[6px]" 
                required
              />
              <Button type="submit" className="w-full h-[34px] text-[12px] font-bold bg-[#06224a] hover:bg-[#0c3974] text-white rounded-[6px]">
                Subscribe
              </Button>
            </form>
          </div>

        </div>

        {/* Bottom strip */}
        <div className="mt-[14px] pt-[14px] border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#94a3b8]">
          <div className="flex items-center gap-1 select-none">
            <span>&copy; {new Date().getFullYear()} Scholarivo. All rights reserved.</span>
            <span>·</span>
            <span>Powered by AASS</span>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3 pr-2">
              <a href="#" className="text-slate-400 hover:text-slate-600 transition-colors" aria-label="Twitter">
                <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
              </a>
              <a href="#" className="text-slate-400 hover:text-slate-600 transition-colors" aria-label="LinkedIn">
                <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.32 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.79M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/>
                </svg>
              </a>
              <a href="#" className="text-slate-400 hover:text-slate-600 transition-colors" aria-label="GitHub">
                <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
