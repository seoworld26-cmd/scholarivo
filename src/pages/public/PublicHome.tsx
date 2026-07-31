import { 
  User, 
  BarChart2, 
  BookOpen, 
  Network, 
  GraduationCap,
  TrendingUp,
  Share2,
  ShieldCheck,
  Star,
  ExternalLink
} from "lucide-react";

// Central constant for future conversions to sign-up route
export const SIGNUP_ROUTE = "/signup";

export function PublicHome() {

  // Mock values for the line chart (Elena Fischer)
  const citationGraphPoints = [
    { val: 320 },
    { val: 560 },
    { val: 860 },
    { val: 1300 },
    { val: 1900 },
    { val: 2700 },
    { val: 3800 },
    { val: 5100 },
    { val: 6840 },
  ];

  // SVG coordinates converter helper for line chart (500x120 viewBox)
  const chartWidth = 500;
  const chartHeight = 110;
  const maxVal = 6840;
  
  const getPointsString = () => {
    return citationGraphPoints.map((p, idx) => {
      const x = (idx / (citationGraphPoints.length - 1)) * (chartWidth - 40) + 20;
      const y = chartHeight - (p.val / maxVal) * (chartHeight - 35) - 15;
      return `${x},${y}`;
    }).join(" ");
  };

  const getAreaPointsString = () => {
    const points = getPointsString();
    return `20,${chartHeight - 15} ${points} ${chartWidth - 20},${chartHeight - 15}`;
  };

  // Professional Female Researcher SVG avatar
  const ElenaFischerAvatar = () => (
    <svg viewBox="0 0 100 100" className="w-full h-full object-cover">
      <defs>
        <linearGradient id="avatar-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill="url(#avatar-bg)" />
      <path d="M 26 58 C 22 40, 24 22, 50 16 C 76 22, 78 40, 74 58" fill="#543D2B" />
      <rect x="44" y="52" width="12" height="14" fill="#f8d7b8" />
      <ellipse cx="50" cy="38" rx="20" ry="23" fill="#f8d7b8" />
      <path d="M 47 36 Q 50 34 53 36" fill="none" stroke="#b45309" strokeWidth="1.2" />
      <circle cx="42" cy="36" r="2.2" fill="#1e293b" />
      <circle cx="58" cy="36" r="2.2" fill="#1e293b" />
      <path d="M 37 31 C 40 30, 44 32, 46 33" fill="none" stroke="#451a03" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M 63 31 C 60 30, 56 32, 54 33" fill="none" stroke="#451a03" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="42" cy="36" r="6.8" fill="none" stroke="#b45309" strokeWidth="1" />
      <circle cx="58" cy="36" r="6.8" fill="none" stroke="#b45309" strokeWidth="1" />
      <path d="M 50 37 L 49 43 L 51 43" fill="none" stroke="#d97706" strokeWidth="1" strokeLinecap="round" />
      <path d="M 44 47 Q 50 51 56 47" fill="none" stroke="#e11d48" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M 30 24 C 40 16, 60 16, 70 24 C 75 32, 75 42, 73 48 C 65 30, 58 24, 50 24 C 42 24, 35 30, 27 48 C 25 42, 25 32, 30 24 Z" fill="#3D291C" />
      <path d="M 38 65 L 50 82 L 62 65 Z" fill="white" />
      <path d="M 36 63 L 50 78 L 38 80" fill="none" stroke="#cbd5e1" strokeWidth="1" />
      <path d="M 64 63 L 50 78 L 62 80" fill="none" stroke="#cbd5e1" strokeWidth="1" />
      <path d="M 22 76 C 22 62, 35 56, 38 58 L 50 78 L 62 58 C 65 56, 78 62, 78 76 L 78 100 L 22 100 Z" fill="#0f172a" />
      <path d="M 38 58 L 46 76" fill="none" stroke="#1e293b" strokeWidth="1.5" />
      <path d="M 62 58 L 54 76" fill="none" stroke="#1e293b" strokeWidth="1.5" />
    </svg>
  );

  return (
    <div className="w-full max-w-full overflow-x-hidden flex flex-col items-center bg-[#FAFBFD] min-h-screen">
      {/* Global CSS settings to enforce overflow boundaries */}
      <style dangerouslySetInnerHTML={{__html: `
        html, body {
          overflow-x: hidden !important;
          max-width: 100% !important;
        }
        * {
          box-sizing: border-box;
        }
        img, svg {
          max-width: 100%;
          height: auto;
        }
      `}} />
      
      {/* Centered main container: max-width 1440px, margin: 0 auto */}
      <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 flex flex-col box-border">
        
        {/* 1. HERO SECTION */}
        <section 
          id="HeroSection"
          className="w-full grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-[44px] items-start pt-[18px] pb-[10px] text-left relative box-border min-h-auto"
          style={{
            backgroundImage: "radial-gradient(rgba(37, 99, 235, 0.03) 1px, transparent 1px)",
            backgroundSize: "20px 20px"
          }}
        >
          {/* Left Column (Hero left text: max-width 560px) */}
          <div id="HeroTextBlock" className="max-w-[560px] w-full flex flex-col select-none box-border">
            {/* Badge */}
            <div className="inline-flex items-center self-start gap-1.5 bg-[#eaf2ff] text-[#1d5fd8] font-bold text-[12px] h-[28px] px-[14px] rounded-full mb-[16px]">
              <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[#1d5fd8]" />
              Your Academic Identity. Your Impact. Amplified.
            </div>

            {/* Headline */}
            <h1 className="text-[48px] font-black text-[#0f172a] leading-[1.08] tracking-[-0.04em] mb-[20px]">
              Build, manage, and share your <span className="text-[#2563eb]">academic impact</span>
            </h1>

            {/* Paragraph */}
            <p className="text-[16px] leading-[1.55] text-[#53647c] max-w-[540px] mb-[22px]">
              Scholarivo is your all-in-one platform to create a public scholar profile, track research impact, showcase projects, teaching, and innovations, and connect with the global academic community.
            </p>

            {/* Mini Benefits Row (Directly below paragraph, buttons removed) */}
            <div className="grid grid-cols-3 gap-[22px] border-t border-[#e6edf5] pt-[18px]">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#eaf2ff] flex items-center justify-center shrink-0">
                  <GraduationCap className="h-4 w-4 text-[#1d5fd8]" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[13px] font-bold text-[#0f172a] block">Showcase</span>
                  <span className="text-[11px] leading-[1.3] text-[#64748b] block">Your research and expertise</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#eaf2ff] flex items-center justify-center shrink-0">
                  <TrendingUp className="h-4 w-4 text-[#1d5fd8]" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[13px] font-bold text-[#0f172a] block">Track</span>
                  <span className="text-[11px] leading-[1.3] text-[#64748b] block">Citations and research impact</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#eaf2ff] flex items-center justify-center shrink-0">
                  <Share2 className="h-4 w-4 text-[#1d5fd8]" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[13px] font-bold text-[#0f172a] block">Connect</span>
                  <span className="text-[11px] leading-[1.3] text-[#64748b] block">Collaborate with scholars globally</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (Hero dashboard preview: max-width 100%, overflow hidden) */}
          <div id="HeroDashboardPreview" className="w-full max-w-full overflow-hidden box-border">
            {/* Dashboard Browser Card */}
            <div className="w-full h-[430px] rounded-[14px] border border-[#d8e2ee] bg-white shadow-[0_18px_40px_rgba(15,23,42,0.10)] overflow-hidden flex flex-col select-none">
              
              {/* Browser Top Address Bar */}
              <div className="h-[32px] bg-[#f8fafc] px-3.5 flex items-center gap-2 border-b border-[#e5eaf1] shrink-0">
                <div className="flex gap-1.5 shrink-0">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#f87171' }} />
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#fbbf24' }} />
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#34d399' }} />
                </div>
                <div className="bg-white text-[9px] text-slate-400 rounded-[5px] h-[18px] w-[55%] mx-auto flex items-center justify-center shadow-sm border border-[#e5eaf1] font-mono truncate">
                  scholarivo.com/elena-fischer
                </div>
              </div>

              {/* Mini Nav row inside browser mockup */}
              <div className="h-[24px] px-3.5 bg-white border-b border-slate-100 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-1">
                  <div className="w-3.5 h-3.5 rounded bg-[#06224a] flex items-center justify-center text-[9px] font-extrabold text-white">e</div>
                  <span className="text-[9px] font-bold text-slate-800">Scholarivo</span>
                </div>
                <div className="flex items-center gap-2 text-[8px] font-medium text-slate-500">
                  <span className="text-[#06224a] font-bold">Home</span>
                  <span>Metrics</span>
                  <span>Publications</span>
                  <span>Projects</span>
                  <span>Teaching</span>
                  <span>Experience</span>
                  <span>Awards</span>
                  <span>Network</span>
                </div>
                <div className="bg-[#06224a] text-white text-[7px] font-bold px-2 py-0.5 rounded cursor-pointer flex items-center gap-0.5">
                  Admin <ExternalLink className="h-2 w-2" />
                </div>
              </div>

              {/* Inside Dashboard Content */}
              <div className="p-[12px] flex-1 flex flex-col justify-between bg-slate-50/50">
                {/* Dark Profile Strip */}
                <div className="h-[76px] rounded-[10px] bg-gradient-to-r from-[#06224a] to-[#073b77] flex justify-between items-center px-4 shrink-0 text-left">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-[52px] h-[52px] rounded-full border-2 border-white/20 overflow-hidden bg-slate-200 shrink-0">
                      <ElenaFischerAvatar />
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <h3 className="font-extrabold text-[14px] text-white truncate flex items-center gap-1">
                        Dr. Elena Fischer
                        <span className="bg-[#2563eb] text-[6px] font-black tracking-widest px-1.5 py-0.5 rounded uppercase">VERIFIED</span>
                      </h3>
                      <p className="text-[9px] text-[#cbd5e1] font-medium truncate">Professor of Finance</p>
                      <p className="text-[8px] text-[#cbd5e1]/80 truncate">University of Amsterdam · Amsterdam, Netherlands</p>
                    </div>
                  </div>

                  {/* Metric mini cards inside profile strip */}
                  <div className="flex gap-1.5 shrink-0">
                    <div className="w-[64px] h-[46px] rounded-[8px] bg-white/10 flex flex-col justify-center items-center">
                      <span className="text-[15px] font-extrabold text-white leading-none">312</span>
                      <span className="text-[7px] text-slate-300 block uppercase font-bold mt-0.5">Pubs</span>
                    </div>
                    <div className="w-[64px] h-[46px] rounded-[8px] bg-white/10 flex flex-col justify-center items-center">
                      <span className="text-[15px] font-extrabold text-white leading-none">6,840</span>
                      <span className="text-[7px] text-slate-300 block uppercase font-bold mt-0.5">Citations</span>
                    </div>
                    <div className="w-[64px] h-[46px] rounded-[8px] bg-white/10 flex flex-col justify-center items-center">
                      <span className="text-[15px] font-extrabold text-white leading-none">41</span>
                      <span className="text-[7px] text-slate-300 block uppercase font-bold mt-0.5">h-index</span>
                    </div>
                    <div className="w-[64px] h-[46px] rounded-[8px] bg-white/10 flex flex-col justify-center items-center">
                      <span className="text-[15px] font-extrabold text-white leading-none">76</span>
                      <span className="text-[7px] text-slate-300 block uppercase font-bold mt-0.5">i10-idx</span>
                    </div>
                  </div>
                </div>

                {/* Middle Dashboard Grid */}
                <div className="grid grid-cols-3 gap-[10px] shrink-0">
                  {/* Card 1: Publication Quality */}
                  <div className="h-[130px] rounded-[10px] border border-[#e2e8f0] bg-white p-[10px] flex flex-col justify-between items-center text-center shadow-sm">
                    <span className="text-[9px] font-extrabold text-[#64748b] uppercase tracking-[0.04em] block">Publication Quality</span>
                    <div className="relative w-12 h-12 flex items-center justify-center my-0.5">
                      <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
                        <circle cx="18" cy="18" r="15.915" fill="none" stroke="#f1f5f9" strokeWidth="4" />
                        <circle cx="18" cy="18" r="15.915" fill="none" stroke="oklch(0.65 0.18 155)" strokeWidth="4.2" strokeDasharray="36.7 63.3" strokeDashoffset="100" />
                        <circle cx="18" cy="18" r="15.915" fill="none" stroke="oklch(0.55 0.18 220)" strokeWidth="4.2" strokeDasharray="21.7 78.3" strokeDashoffset="63.3" />
                        <circle cx="18" cy="18" r="15.915" fill="none" stroke="oklch(0.70 0.15 70)" strokeWidth="4.2" strokeDasharray="21.7 78.3" strokeDashoffset="41.6" />
                        <circle cx="18" cy="18" r="15.915" fill="none" stroke="oklch(0.55 0.10 260)" strokeWidth="4.2" strokeDasharray="13.3 86.7" strokeDashoffset="19.9" />
                      </svg>
                      <div className="absolute flex flex-col items-center justify-center">
                        <span className="text-[10px] font-black text-[#0f172a] leading-none">300</span>
                        <span className="text-[5px] text-slate-400 uppercase font-bold">Papers</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-x-1 gap-y-0.5 text-[6px] w-full pt-1 border-t border-slate-100">
                      <div className="flex items-center gap-0.5 truncate"><div className="w-1 h-1 rounded-full bg-[oklch(0.65_0.18_155)]" /> Q1 (110)</div>
                      <div className="flex items-center gap-0.5 truncate"><div className="w-1 h-1 rounded-full bg-[oklch(0.55_0.18_220)]" /> Q2 (65)</div>
                      <div className="flex items-center gap-0.5 truncate"><div className="w-1 h-1 rounded-full bg-[oklch(0.70_0.15_70)]" /> Q3 (65)</div>
                      <div className="flex items-center gap-0.5 truncate"><div className="w-1 h-1 rounded-full bg-[oklch(0.55_0.10_260)]" /> Q4 (40)</div>
                    </div>
                  </div>

                  {/* Card 2: Citation Growth */}
                  <div className="h-[130px] rounded-[10px] border border-[#e2e8f0] bg-white p-[10px] flex flex-col justify-between shadow-sm">
                    <div className="flex items-center justify-between border-b pb-0.5">
                      <span className="text-[9px] font-extrabold text-[#64748b] uppercase tracking-[0.04em]">Citation Growth</span>
                    </div>
                    <div className="my-0.5 relative">
                      <svg viewBox="0 0 500 110" className="w-full h-auto">
                        <defs>
                          <linearGradient id="gradient-citation-graph" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.15" />
                            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0" />
                          </linearGradient>
                        </defs>
                        <path d={getAreaPointsString()} fill="url(#gradient-citation-graph)" />
                        <path d={`M ${getPointsString()}`} fill="none" stroke="#2563eb" strokeWidth="2.8" strokeLinecap="round" />
                        {citationGraphPoints.map((p, idx) => {
                          const x = (idx / (citationGraphPoints.length - 1)) * (chartWidth - 40) + 20;
                          const y = chartHeight - (p.val / maxVal) * (chartHeight - 35) - 15;
                          return (
                            <g key={idx}>
                              <circle cx={x} cy={y} r="4.5" fill="#2563eb" stroke="white" strokeWidth="1.5" />
                              <text x={x} y={y - 8} textAnchor="middle" fill="#0f172a" fontSize="16" fontWeight="bold" fontFamily="monospace">
                                {p.val}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                    <div className="flex justify-between text-[6px] text-slate-400 border-t pt-1 font-mono">
                      <span>2018</span>
                      <span>2022</span>
                      <span>2026</span>
                    </div>
                  </div>

                  {/* Card 3: Indexing Coverage */}
                  <div className="h-[130px] rounded-[10px] border border-[#e2e8f0] bg-white p-[10px] flex flex-col justify-between shadow-sm text-left">
                    <span className="text-[9px] font-extrabold text-[#64748b] uppercase tracking-[0.04em] block">Indexing Coverage</span>
                    <div className="grid grid-cols-2 gap-1 pt-0.5">
                      <div className="bg-slate-50/50 p-1 border border-slate-100 rounded text-center">
                        <span className="text-[10px] font-bold text-[#0f172a] block">180</span>
                        <span className="text-[6px] text-slate-400 uppercase block font-bold">Scopus</span>
                      </div>
                      <div className="bg-slate-50/50 p-1 border border-slate-100 rounded text-center">
                        <span className="text-[10px] font-bold text-[#0f172a] block">145</span>
                        <span className="text-[6px] text-slate-400 uppercase block font-bold">WoS</span>
                      </div>
                      <div className="bg-slate-50/50 p-1 border border-slate-100 rounded text-center">
                        <span className="text-[10px] font-bold text-[#0f172a] block">52</span>
                        <span className="text-[6px] text-slate-400 uppercase block font-bold">ESCI</span>
                      </div>
                      <div className="bg-slate-50/50 p-1 border border-slate-100 rounded text-center">
                        <span className="text-[10px] font-bold text-[#0f172a] block">88</span>
                        <span className="text-[6px] text-slate-400 uppercase block font-bold">SCI</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Card: Active research projects card */}
                <div className="h-[76px] rounded-[10px] border border-[#e2e8f0] bg-white p-[10px] flex flex-col justify-between shadow-sm text-left shrink-0">
                  <div className="flex justify-between items-center border-b border-slate-100 pb-0.5">
                    <span className="text-[9px] font-extrabold text-[#64748b] uppercase tracking-[0.04em]">Active Research Projects</span>
                    <span className="text-[8px] text-[#2563eb] font-semibold cursor-pointer">View All</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[8px] font-semibold text-slate-700">
                        <span className="truncate max-w-[80%]">ESG & Stability in Europe</span>
                        <span className="font-mono">92%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-[6px] rounded-full overflow-hidden">
                        <div className="bg-[#2563eb] h-full rounded-full" style={{ width: "92%" }} />
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[8px] font-semibold text-slate-700">
                        <span className="truncate max-w-[80%]">Green Finance Transition</span>
                        <span className="font-mono">90%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-[6px] rounded-full overflow-hidden">
                        <div className="bg-[#2563eb] h-full rounded-full" style={{ width: "90%" }} />
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          </div>
        </section>

        {/* 2. FOUR FEATURE CARDS (without Learn more links) */}
        <section id="FeatureCardsRow" className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[18px] mt-[8px] mb-[14px]">
          
          {/* Card 1: Profile & Bio */}
          <div className="h-[110px] rounded-[12px] border border-[#e0e7ef] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.04)] p-[18px] flex gap-[14px] align-items-center text-left">
            <div className="w-9 h-9 rounded-[10px] bg-[#eaf2ff] flex items-center justify-center shrink-0 text-[#1d5fd8]">
              <User className="h-5 w-5" />
            </div>
            <div className="flex-1 flex flex-col justify-center min-w-0">
              <h3 className="font-extrabold text-[15px] text-[#0f172a] truncate">Profile & Bio</h3>
              <p className="text-[12px] leading-[1.35] text-[#64748b] line-clamp-2 mt-1">
                Create a professional academic profile with your bio, CV, affiliations.
              </p>
            </div>
          </div>

          {/* Card 2: Research Metrics */}
          <div className="h-[110px] rounded-[12px] border border-[#e0e7ef] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.04)] p-[18px] flex gap-[14px] align-items-center text-left">
            <div className="w-9 h-9 rounded-[10px] bg-[#eaf2ff] flex items-center justify-center shrink-0 text-[#1d5fd8]">
              <BarChart2 className="h-5 w-5" />
            </div>
            <div className="flex-1 flex flex-col justify-center min-w-0">
              <h3 className="font-extrabold text-[15px] text-[#0f172a] truncate">Research Metrics</h3>
              <p className="text-[12px] leading-[1.35] text-[#64748b] line-clamp-2 mt-1">
                Track publications, citations, h-index, and research impact visually.
              </p>
            </div>
          </div>

          {/* Card 3: Publications & Projects */}
          <div className="h-[110px] rounded-[12px] border border-[#e0e7ef] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.04)] p-[18px] flex gap-[14px] align-items-center text-left">
            <div className="w-9 h-9 rounded-[10px] bg-[#eaf2ff] flex items-center justify-center shrink-0 text-[#1d5fd8]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="flex-1 flex flex-col justify-center min-w-0">
              <h3 className="font-extrabold text-[15px] text-[#0f172a] truncate">Publications & Projects</h3>
              <p className="text-[12px] leading-[1.35] text-[#64748b] line-clamp-2 mt-1">
                Showcase publications, grants, and active research projects.
              </p>
            </div>
          </div>

          {/* Card 4: Scholarivo Network */}
          <div className="h-[110px] rounded-[12px] border border-[#e0e7ef] bg-white shadow-[0_6px_18px_rgba(15,23,42,0.04)] p-[18px] flex gap-[14px] align-items-center text-left">
            <div className="w-9 h-9 rounded-[10px] bg-[#eaf2ff] flex items-center justify-center shrink-0 text-[#1d5fd8]">
              <Network className="h-5 w-5" />
            </div>
            <div className="flex-1 flex flex-col justify-center min-w-0">
              <h3 className="font-extrabold text-[15px] text-[#0f172a] truncate">Scholarivo Network</h3>
              <p className="text-[12px] leading-[1.35] text-[#64748b] line-clamp-2 mt-1">
                Connect with researchers, explore collaborations, and network globally.
              </p>
            </div>
          </div>
      </section>

      {/* 3. TRUST METRICS STRIP */}
      <section id="TrustMetricsStrip" className="w-full py-2 mt-[14px] mb-[14px] select-none">
        <div className="h-auto sm:h-[72px] border border-[#cfe0ff] bg-[#f0f6ff] rounded-[12px] px-6 py-4 sm:py-0 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left animate-none">
          {/* Left info */}
          <div className="flex items-center gap-3 shrink-0 max-w-[220px]">
            <ShieldCheck className="h-5 w-5 text-[#2563eb]" />
            <span className="text-[13px] font-bold text-[#0f172a]">Trusted by scholars around the world</span>
          </div>

          {/* Right Metrics Grid */}
          <div className="flex flex-wrap sm:flex-nowrap justify-center gap-y-2 gap-x-5 lg:gap-x-7 items-center text-left w-full sm:w-auto">
            <div className="border-b sm:border-b-0 sm:border-r pb-2 sm:pb-0 pr-0 sm:pr-5 last:border-b-0 last:border-r-0 border-[#cfe0ff] w-full sm:w-auto text-center sm:text-left">
              <span className="text-[22px] font-black text-[#2563eb] leading-none block">25K+</span>
              <span className="text-[10px] text-[#64748b] block uppercase font-bold mt-0.5">Scholar Profiles</span>
            </div>
            <div className="border-b sm:border-b-0 sm:border-r pb-2 sm:pb-0 pr-0 sm:pr-5 last:border-b-0 last:border-r-0 border-[#cfe0ff] w-full sm:w-auto text-center sm:text-left">
              <span className="text-[22px] font-black text-[#2563eb] leading-none block">1.5M+</span>
              <span className="text-[10px] text-[#64748b] block uppercase font-bold mt-0.5">Pubs Tracked</span>
            </div>
            <div className="border-b sm:border-b-0 sm:border-r pb-2 sm:pb-0 pr-0 sm:pr-5 last:border-b-0 last:border-r-0 border-[#cfe0ff] w-full sm:w-auto text-center sm:text-left">
              <span className="text-[22px] font-black text-[#2563eb] leading-none block">18M+</span>
              <span className="text-[10px] text-[#64748b] block uppercase font-bold mt-0.5">Citations</span>
            </div>
            <div className="border-b sm:border-b-0 sm:border-r pb-2 sm:pb-0 pr-0 sm:pr-5 last:border-b-0 last:border-r-0 border-[#cfe0ff] w-full sm:w-auto text-center sm:text-left">
              <span className="text-[22px] font-black text-[#2563eb] leading-none block">100+</span>
              <span className="text-[10px] text-[#64748b] block uppercase font-bold mt-0.5">Countries</span>
            </div>
            <div className="flex flex-col items-center sm:items-start">
              <div className="flex gap-0.5 text-[#2563eb] shrink-0">
                <Star className="h-3.5 w-3.5 fill-current" />
                <Star className="h-3.5 w-3.5 fill-current" />
                <Star className="h-3.5 w-3.5 fill-current" />
                <Star className="h-3.5 w-3.5 fill-current" />
                <Star className="h-3.5 w-3.5 fill-current" />
              </div>
              <span className="text-[11px] text-slate-500 block font-semibold mt-0.5">4.9/5 verified scholars</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. THREE BOTTOM SHOWCASE CARDS (without CTA Explore/View links) */}
      <section id="ShowcaseCardsRow" className="w-full grid grid-cols-1 lg:grid-cols-3 gap-[18px] mt-[14px] mb-[18px]">
        
        {/* Card 1: Profile Management */}
        <div id="ProfileManagementShowcase" className="h-[112px] rounded-[12px] border border-[#dbeafe] bg-[#f1f6ff] p-[14px] grid grid-cols-[45%_55%] gap-[14px] align-items-center overflow-hidden text-left">
          {/* Mockup */}
          <div className="h-[82px] rounded-[8px] bg-white shadow-sm border border-slate-200/60 flex text-left select-none overflow-hidden shrink-0">
            <div className="w-[30%] bg-[#06224a] p-1 flex flex-col gap-1">
              <div className="w-4 h-1 bg-white/20 rounded-sm" />
              <div className="w-full h-1 bg-white/35 rounded-sm" />
              <div className="w-3/4 h-1 bg-white/10 rounded-sm" />
              <div className="w-full h-1 bg-white/10 rounded-sm" />
            </div>
            <div className="flex-1 p-1 flex flex-col justify-between">
              <div className="flex items-center gap-1">
                <div className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                <div className="w-10 h-1 bg-slate-300 rounded-sm" />
              </div>
              <div className="space-y-1">
                <div className="w-full h-1 bg-slate-100 border rounded-sm" />
                <div className="w-5/6 h-1 bg-slate-100 border rounded-sm" />
              </div>
              <div className="w-6 h-1.5 bg-[#2563eb] rounded-sm self-end" />
            </div>
          </div>
          {/* Content (links removed) */}
          <div className="flex flex-col justify-center h-full min-w-0">
            <h3 className="font-extrabold text-[15px] text-[#0f172a] truncate">Profile Management</h3>
            <p className="text-[12px] leading-[1.35] text-[#64748b] line-clamp-2 mt-1">
              Easily manage your profile, bio, CV, affiliations, and academic identity.
            </p>
          </div>
        </div>

        {/* Card 2: Research Metrics */}
        <div id="ResearchMetricsShowcase" className="h-[112px] rounded-[12px] border border-[#dbeafe] bg-[#effdf6] p-[14px] grid grid-cols-[45%_55%] gap-[14px] align-items-center overflow-hidden text-left">
          {/* Mockup */}
          <div className="h-[82px] rounded-[8px] bg-white shadow-sm border border-slate-200/60 p-1 flex flex-col justify-between select-none overflow-hidden shrink-0">
            <div className="grid grid-cols-3 gap-0.5">
              <div className="bg-slate-50 border rounded-sm p-[1px] text-center text-[5px] leading-none font-bold scale-90">312</div>
              <div className="bg-slate-50 border rounded-sm p-[1px] text-center text-[5px] leading-none font-bold scale-90">6.8K</div>
              <div className="bg-slate-50 border rounded-sm p-[1px] text-center text-[5px] leading-none font-bold scale-90">41</div>
            </div>
            <div className="flex justify-between items-center gap-1 flex-1 py-1">
              <div className="relative w-5 h-5 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
                  <circle cx="18" cy="18" r="15.915" fill="none" stroke="#f1f5f9" strokeWidth="4" />
                  <circle cx="18" cy="18" r="15.915" fill="none" stroke="oklch(0.65 0.18 155)" strokeWidth="4.5" strokeDasharray="70 30" strokeDashoffset="100" />
                </svg>
                <span className="absolute text-[4px] font-black text-slate-800 scale-90">300</span>
              </div>
              <div className="flex-1 h-5 flex items-end">
                <svg viewBox="0 0 100 40" className="w-full h-full">
                  <path d="M 10 35 Q 30 25 50 20 T 90 5" fill="none" stroke="#2563eb" strokeWidth="2" />
                  <circle cx="90" cy="5" r="2" fill="#2563eb" />
                </svg>
              </div>
            </div>
            <div className="w-full bg-[#10b981]/25 h-0.5 rounded-full" />
          </div>
          {/* Content (links removed) */}
          <div className="flex flex-col justify-center h-full min-w-0">
            <h3 className="font-extrabold text-[15px] text-[#0f172a] truncate">Research Metrics</h3>
            <p className="text-[12px] leading-[1.35] text-[#64748b] line-clamp-2 mt-1">
              Beautiful dashboards to visualize your research impact and growth.
            </p>
          </div>
        </div>

        {/* Card 3: Research Projects */}
        <div id="ResearchProjectsShowcase" className="h-[112px] rounded-[12px] border border-[#dbeafe] bg-[#faf5ff] p-[14px] grid grid-cols-[45%_55%] gap-[14px] align-items-center overflow-hidden text-left">
          {/* Mockup */}
          <div className="h-[82px] rounded-[8px] bg-white shadow-sm border border-slate-200/60 p-1 flex flex-col justify-between select-none overflow-hidden shrink-0 text-[5px]">
            <div className="border border-slate-100 p-0.5 rounded-sm bg-slate-50/50">
              <div className="flex justify-between font-bold scale-90 origin-left">
                <span>ESG Investment</span>
                <span>92%</span>
              </div>
              <div className="w-full bg-slate-200 h-[3px] rounded-full overflow-hidden mt-0.5">
                <div className="bg-[#2563eb] h-full" style={{ width: "92%" }} />
              </div>
            </div>
            <div className="border border-slate-100 p-0.5 rounded-sm bg-slate-50/50">
              <div className="flex justify-between font-bold scale-90 origin-left">
                <span>Green Finance</span>
                <span>90%</span>
              </div>
              <div className="w-full bg-slate-200 h-[3px] rounded-full overflow-hidden mt-0.5">
                <div className="bg-[#2563eb] h-full" style={{ width: "90%" }} />
              </div>
            </div>
            <div className="w-full bg-purple-500/25 h-0.5 rounded-full" />
          </div>
          {/* Content (links removed) */}
          <div className="flex flex-col justify-center h-full min-w-0">
            <h3 className="font-extrabold text-[15px] text-[#0f172a] truncate">Research Projects</h3>
            <p className="text-[12px] leading-[1.35] text-[#64748b] line-clamp-2 mt-1">
              Highlight your research projects, grants, and collaborative work.
            </p>
          </div>
        </div>

      </section>

      </div>
    </div>
  );
}
