import React, { useState, useEffect } from "react";
import { StatCard } from "@/components/StatCard";
import { useScholarData } from "@/context/ScholarDataContext";
import { TrendingUp, BookOpen, Award, Users, BarChart2, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { QuartileBadge } from "@/components/publications/QuartileBadge";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";
import { getPublishedPublications } from "@/lib/publicPublicationSelectors";
import { usePlatformDesign } from "@/context/PlatformDesignContext";
import { getCardAnimationClass, getCardDesignStyle } from "@/lib/platformDesignSettings";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from "recharts";

const formatSyncDateFull = (dateStr?: string | null) => {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";
  const day = d.getDate();
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
};

export function PublicResearch() {
  const { researchMetrics, scholarProfile, citationGrowthGS, citationGrowthScopus, publications } = useScholarData();
  const publicationQuality = usePublicationQuality(publications);
  const { settings } = usePlatformDesign();
  const metricsDesign = settings.metrics;
  const metricStyle = getCardDesignStyle(metricsDesign, settings.general);
  const metricAnimationClass = getCardAnimationClass(metricsDesign);
  const sectionHeadingStyle: React.CSSProperties = { fontFamily: metricsDesign.sectionHeadingTypography.fontFamily, fontWeight: metricsDesign.sectionHeadingTypography.fontWeight, color: metricsDesign.sectionHeadingTypography.fontColour };

  // Chart type switcher state, default to "line"
  const [chartType, setChartType] = useState<"line" | "area" | "bar">(() => {
    const saved = localStorage.getItem("scholarivo_chart_type");
    if (saved === "line" || saved === "area" || saved === "bar") return saved;
    return "line";
  });

  const handleChartTypeChange = (type: "line" | "area" | "bar") => {
    setChartType(type);
    localStorage.setItem("scholarivo_chart_type", type);
  };

  // Safe window overflow-x control when metrics page is loaded
  useEffect(() => {
    document.documentElement.style.overflowX = "hidden";
    document.body.style.overflowX = "hidden";
    return () => {
      document.documentElement.style.overflowX = "";
      document.body.style.overflowX = "";
    };
  }, []);

  // Subtle academic SaaS card styling
  const metricCardClass = "scholarivo-metrics-card border rounded-2xl transition-all duration-200 ease-in-out hover:-translate-y-[3px] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)]";

  // Auto calculate Total Publications from published records only
  const publishedPubsForMetrics = getPublishedPublications(publications);
  const autoTotalPublications = publishedPubsForMetrics.length;

  // Auto calculate Q1 Q2 Q3 Q4 from published publication records only
  // Count only records where: status is Published, hidden is not true, visibility is not private if visibility exists
  const countQuartile = (q: string): number => {
    let count = 0;
    for (const p of publishedPubsForMetrics) {
      if (publicationQuality.get(p.id)?.quartile === q) {
        count++;
      }
    }
    return count;
  };

  const autoQ1 = countQuartile("Q1");
  const autoQ2 = countQuartile("Q2");
  const autoQ3 = countQuartile("Q3");
  const autoQ4 = countQuartile("Q4");
  const autoScopus = publishedPubsForMetrics.filter(publication => publicationQuality.get(publication.id)?.scopus === true).length;
  const autoAbdc = publishedPubsForMetrics.filter(publication => Boolean(publicationQuality.get(publication.id)?.abdcRank)).length;
  const autoAbs = publishedPubsForMetrics.filter(publication => Boolean(publicationQuality.get(publication.id)?.absGrade)).length;

  // Safe getters for Google Scholar and Scopus metrics
  const getGSCitations = (): number => {
    if (researchMetrics) {
      if (researchMetrics.googleScholarTotalCitations !== undefined) return Number(researchMetrics.googleScholarTotalCitations) || 0;
      if ((researchMetrics as any).totalGoogleScholarCitations !== undefined) return Number((researchMetrics as any).totalGoogleScholarCitations) || 0;
      if ((researchMetrics as any).googleScholar?.citations !== undefined) return Number((researchMetrics as any).googleScholar.citations) || 0;
      if ((researchMetrics as any).profile?.totalCitations !== undefined) return Number((researchMetrics as any).profile.totalCitations) || 0;
      return Number(researchMetrics.totalCitations) || 0;
    }
    return 0;
  };

  const getGSHIndex = (): number => {
    if (researchMetrics) {
      if (researchMetrics.googleScholarHIndex !== undefined) return Number(researchMetrics.googleScholarHIndex) || 0;
      if ((researchMetrics as any).googleScholar?.hIndex !== undefined) return Number((researchMetrics as any).googleScholar.hIndex) || 0;
      if ((researchMetrics as any).profile?.hIndex !== undefined) return Number((researchMetrics as any).profile.hIndex) || 0;
      return Number(researchMetrics.hIndex) || 0;
    }
    return 0;
  };

  const getGSI10Index = (): number => {
    if (researchMetrics) {
      if (researchMetrics.googleScholarI10Index !== undefined) return Number(researchMetrics.googleScholarI10Index) || 0;
      if ((researchMetrics as any).googleScholar?.i10Index !== undefined) return Number((researchMetrics as any).googleScholar.i10Index) || 0;
      if ((researchMetrics as any).profile?.i10Index !== undefined) return Number((researchMetrics as any).profile.i10Index) || 0;
      return Number(researchMetrics.i10Index) || 0;
    }
    return 0;
  };

  const getScopusCitations = (): number => {
    if (researchMetrics) {
      if (researchMetrics.scopusTotalCitations !== undefined) return Number(researchMetrics.scopusTotalCitations) || 0;
      if ((researchMetrics as any).totalScopusCitations !== undefined) return Number((researchMetrics as any).totalScopusCitations) || 0;
      if ((researchMetrics as any).scopus?.citations !== undefined) return Number((researchMetrics as any).scopus.citations) || 0;
    }
    return 0;
  };

  const getScopusHIndex = (): number => {
    if (researchMetrics) {
      if (researchMetrics.scopusHIndex !== undefined) return Number(researchMetrics.scopusHIndex) || 0;
      if ((researchMetrics as any).scopus?.hIndex !== undefined) return Number((researchMetrics as any).scopus.hIndex) || 0;
    }
    return 0;
  };

  // Google Scholar sync logs from localStorage
  const lastGsSyncAt = localStorage.getItem("scholarivo_last_gs_sync_at");
  const nextGsSyncAvailableAt = localStorage.getItem("scholarivo_next_gs_sync_available_at");
  
  const lastSyncFormatted = formatSyncDateFull(lastGsSyncAt);
  const nextSyncFormatted = formatSyncDateFull(nextGsSyncAvailableAt);

  // Core Research Impact Cards
  const coreImpactCards = [
    { 
      settingKey: "totalPublications", label: metricsDesign.metricLabels.totalPublications,
      value: autoTotalPublications, 
      icon: <BookOpen className="h-4 w-4" />, 
      description: "Auto from published publications", 
      iconClassName: "bg-indigo-50 text-indigo-600 border border-indigo-100",
      className: metricCardClass
    },
    { 
      settingKey: "googleScholarCitations", label: metricsDesign.metricLabels.googleScholarCitations,
      value: getGSCitations(), 
      icon: <TrendingUp className="h-4 w-4" />, 
      description: "Synced from Scholarivo SyncLens", 
      iconClassName: "bg-blue-50 text-blue-600 border border-blue-100",
      className: metricCardClass
    },
    { 
      settingKey: "googleScholarHIndex", label: metricsDesign.metricLabels.googleScholarHIndex,
      value: getGSHIndex(), 
      icon: <BarChart2 className="h-4 w-4" />, 
      description: "Synced from Scholarivo SyncLens", 
      iconClassName: "bg-violet-50 text-violet-600 border border-violet-100",
      className: metricCardClass
    },
    { 
      settingKey: "googleScholarI10Index", label: metricsDesign.metricLabels.googleScholarI10Index,
      value: getGSI10Index(), 
      icon: <BarChart2 className="h-4 w-4" />, 
      description: "Synced from Scholarivo SyncLens", 
      iconClassName: "bg-teal-50 text-teal-600 border border-teal-100",
      className: metricCardClass
    },
    { 
      settingKey: "scopusCitations", label: metricsDesign.metricLabels.scopusCitations,
      value: getScopusCitations(), 
      icon: <TrendingUp className="h-4 w-4" />, 
      description: "Synced from Scopus", 
      iconClassName: "bg-orange-50 text-[#F36C21] border border-orange-100",
      className: metricCardClass
    },
    { 
      settingKey: "scopusHIndex", label: metricsDesign.metricLabels.scopusHIndex,
      value: getScopusHIndex(), 
      icon: <BarChart2 className="h-4 w-4" />, 
      description: "Scopus database", 
      iconClassName: "bg-slate-100 text-slate-600 border border-slate-200",
      className: metricCardClass
    },
  ];

  // Indexing and Publication Quality Cards (Reordered, Peer Reviewed removed)
  const indexingCards = [
    { 
      settingKey: "scopus",
      label: (
        <span className="bg-[#F36C21] text-white text-[12px] font-extrabold px-2.5 py-1 rounded uppercase tracking-wider inline-block text-center">
          {metricsDesign.metricLabels.scopus}
        </span>
      ), 
      value: autoScopus,
      icon: <BookOpen className="h-4 w-4" />, 
      description: "Verified from published records",
      className: metricCardClass 
    },
    { 
      settingKey: "q1", label: <QuartileBadge quartile="Q1" displayLabel={metricsDesign.metricLabels.q1} className="min-w-[50px] px-4 py-1.5 text-[16px]" />,
      value: autoQ1, 
      icon: <Award className="h-4 w-4" />, 
      description: "Q1 quartile", 
      className: metricCardClass 
    },
    { 
      settingKey: "q2", label: <QuartileBadge quartile="Q2" displayLabel={metricsDesign.metricLabels.q2} className="min-w-[50px] px-4 py-1.5 text-[16px]" />,
      value: autoQ2, 
      icon: <Award className="h-4 w-4" />, 
      description: "Q2 quartile", 
      className: metricCardClass 
    },
    { 
      settingKey: "q3", label: <QuartileBadge quartile="Q3" displayLabel={metricsDesign.metricLabels.q3} className="min-w-[50px] px-4 py-1.5 text-[16px]" />,
      value: autoQ3, 
      icon: <Award className="h-4 w-4" />, 
      description: "Q3 quartile", 
      className: metricCardClass 
    },
    { 
      settingKey: "q4", label: <QuartileBadge quartile="Q4" displayLabel={metricsDesign.metricLabels.q4} className="min-w-[50px] px-4 py-1.5 text-[16px]" />,
      value: autoQ4, 
      icon: <Award className="h-4 w-4" />, 
      description: "Q4 quartile", 
      className: metricCardClass 
    },
    { 
      settingKey: "webOfScience", label: metricsDesign.metricLabels.webOfScience,
      value: researchMetrics.wosPublications, 
      icon: <BookOpen className="h-4 w-4" />, 
      description: "WoS database", 
      className: metricCardClass 
    },
    { settingKey: "ssci", label: metricsDesign.metricLabels.ssci, value: Number((researchMetrics as any).ssciPublications) || 0, icon: <Award className="h-4 w-4" />, description: "SSCI indexed", className: metricCardClass },
    { settingKey: "ahci", label: metricsDesign.metricLabels.ahci, value: Number((researchMetrics as any).ahciPublications) || 0, icon: <Award className="h-4 w-4" />, description: "AHCI indexed", className: metricCardClass },
    { settingKey: "abdc", label: metricsDesign.metricLabels.abdc, value: autoAbdc, icon: <Award className="h-4 w-4" />, description: "Verified ABDC classification", className: metricCardClass },
    { settingKey: "abs", label: metricsDesign.metricLabels.abs, value: autoAbs, icon: <Award className="h-4 w-4" />, description: "Verified ABS/AJG grade", className: metricCardClass },
    { 
      settingKey: "esci", label: metricsDesign.metricLabels.esci,
      value: researchMetrics.esciPublications || 0, 
      icon: <Award className="h-4 w-4" />, 
      description: "ESCI indexed", 
      className: metricCardClass 
    },
    { 
      settingKey: "scieSci", label: metricsDesign.metricLabels.scieSci,
      value: researchMetrics.sciPublications || 0, 
      icon: <Award className="h-4 w-4" />, 
      description: "SCI indexed", 
      className: metricCardClass 
    },
    { 
      settingKey: "otherIndexed", label: metricsDesign.metricLabels.otherIndexed,
      value: researchMetrics.otherIndexed, 
      icon: <BookOpen className="h-4 w-4" />, 
      description: "Other indexes", 
      className: metricCardClass 
    },
    { 
      label: "Ongoing Projects", 
      value: researchMetrics.ongoingProjects || 0, 
      icon: <BriefcaseIcon className="h-4 w-4" />, 
      description: "In progress", 
      className: metricCardClass 
    },
    { 
      label: "Completed Projects", 
      value: researchMetrics.completedProjects || 0, 
      icon: <BriefcaseIcon className="h-4 w-4" />, 
      description: "Finished", 
      className: metricCardClass 
    },
    { 
      label: "Students Supervised", 
      value: researchMetrics.studentsSupervised, 
      icon: <Users className="h-4 w-4" />, 
      description: "PhD & Masters", 
      className: metricCardClass 
    },
  ];

  const visibleCoreCards = coreImpactCards.filter(card => metricsDesign.visibleMetrics[card.settingKey] !== false);
  const visibleIndexingCards = indexingCards.slice(0, 13).filter(card => card.settingKey && metricsDesign.visibleMetrics[card.settingKey] !== false);
  const academicCards = indexingCards.slice(13);
  const configuredCard = (card: any, section: "core" | "indexing" | "academic") => {
    const quartileCard = ["q1", "q2", "q3", "q4"].includes(card.settingKey);
    return { ...card, icon: section === "indexing" ? undefined : metricsDesign.showMetricIcons ? card.icon : undefined, description: metricsDesign.showMetricSourceLabels ? card.description : undefined, iconPosition: section === "core" ? metricsDesign.coreImpactIconPosition : metricsDesign.indexingQualityIconPosition, labelPosition: quartileCard ? metricsDesign.quartileBadgePosition : "top-left", style: { ...metricStyle, fontFamily: metricsDesign.cardTypography.fontFamily }, labelStyle: { fontWeight: metricsDesign.cardTypography.labelWeight, color: metricsDesign.cardTypography.labelColour }, valueStyle: { fontWeight: metricsDesign.cardTypography.valueWeight, color: metricsDesign.cardTypography.valueColour }, descriptionStyle: { fontWeight: metricsDesign.cardTypography.captionWeight, color: metricsDesign.cardTypography.captionColour }, animate: metricsDesign.cardAnimation !== "none", className: `${card.className || ""} ${metricAnimationClass}` };
  };

  // Combine Google Scholar and Scopus citation growth for a single chart
  const combinedGrowth = citationGrowthGS.map((gs) => {
    const scopus = citationGrowthScopus.find((s) => s.year === gs.year);
    const gsVal = gs.citations === "" ? 0 : Number(gs.citations);
    const scopusVal = scopus ? (scopus.citations === "" ? 0 : Number(scopus.citations)) : 0;
    return {
      year: gs.year,
      "Google Scholar": gsVal,
      "Scopus": scopusVal,
    };
  });

  const renderChart = () => {
    const commonProps = {
      data: combinedGrowth,
      margin: { top: 10, right: 10, bottom: 0, left: -10 }
    };

    if (chartType === "area") {
      return (
        <AreaChart {...commonProps}>
          <defs>
            <linearGradient id="gsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#173B8F" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#173B8F" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="scopusGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#F36C21" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#F36C21" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
          <XAxis dataKey="year" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "0.5rem" }} />
          <Legend formatter={(value) => {
            const color = value === "Google Scholar" ? "#173B8F" : "#F36C21";
            return <span style={{ color, fontWeight: 600, fontSize: 12 }}>{value}</span>;
          }} />
          <Area type="monotone" dataKey="Google Scholar" stroke="#173B8F" strokeWidth={2.5} fill="url(#gsGrad)" />
          <Area type="monotone" dataKey="Scopus" stroke="#F36C21" strokeWidth={2.5} fill="url(#scopusGrad)" />
        </AreaChart>
      );
    }

    if (chartType === "bar") {
      return (
        <BarChart {...commonProps}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
          <XAxis dataKey="year" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "0.5rem" }} />
          <Legend formatter={(value) => {
            const color = value === "Google Scholar" ? "#173B8F" : "#F36C21";
            return <span style={{ color, fontWeight: 600, fontSize: 12 }}>{value}</span>;
          }} />
          <Bar dataKey="Google Scholar" fill="#173B8F" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Scopus" fill="#F36C21" radius={[4, 4, 0, 0]} />
        </BarChart>
      );
    }

    // Default: Line chart
    return (
      <LineChart {...commonProps}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
        <XAxis dataKey="year" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "0.5rem" }} />
        <Legend formatter={(value) => {
          const color = value === "Google Scholar" ? "#173B8F" : "#F36C21";
          return <span style={{ color, fontWeight: 600, fontSize: 12 }}>{value}</span>;
        }} />
        <Line type="monotone" dataKey="Google Scholar" stroke="#173B8F" strokeWidth={2.5} dot={{ r: 4, strokeWidth: 2 }} activeDot={{ r: 6 }} />
        <Line type="monotone" dataKey="Scopus" stroke="#F36C21" strokeWidth={2.5} dot={{ r: 4, strokeWidth: 2 }} activeDot={{ r: 6 }} />
      </LineChart>
    );
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 box-border">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Research Metrics</h1>
        <p className="text-muted-foreground mt-2">
          Academic impact metrics, publication distribution, and citation growth trends
        </p>
      </div>

      <div className="flex flex-col">
      {/* Core Research Impact */}
      {metricsDesign.showCoreResearchImpact && <div className="mb-8" style={{ order: metricsDesign.sectionOrder.indexOf("coreResearchImpact") }}>
        <h2 className="text-lg font-semibold text-foreground mb-4" style={sectionHeadingStyle}>{metricsDesign.sectionLabels.coreResearchImpact}</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {visibleCoreCards.map((s, i) => (
            <StatCard key={s.settingKey} {...configuredCard(s, "core")} delay={i * 40} />
          ))}
        </div>
        {(lastSyncFormatted || nextSyncFormatted) && (
          <div className="mt-3 flex flex-wrap gap-x-4 text-xs text-muted-foreground/80 font-medium">
            {lastSyncFormatted && <span>Last Google Scholar sync: {lastSyncFormatted}</span>}
            {nextSyncFormatted && <span>Next sync available: {nextSyncFormatted}</span>}
          </div>
        )}
      </div>}

      {/* Divider */}
      <hr className="border-border dark:border-primary/20 mb-8 section-divider" />

      {/* Indexing and Publication Quality */}
      {metricsDesign.showIndexingAndQuality && <div className="mb-8" style={{ order: metricsDesign.sectionOrder.indexOf("indexingAndQuality") }}>
        <h2 className="text-lg font-semibold text-foreground mb-4" style={sectionHeadingStyle}>{metricsDesign.sectionLabels.indexingAndQuality}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {visibleIndexingCards.map((s, i) => (
            <StatCard key={s.settingKey} {...configuredCard(s, "indexing")} delay={(i + 4) * 30} />
          ))}
        </div>
      </div>}

      {/* Research Areas & Collaboration Countries */}
      {metricsDesign.showAcademicActivity && <div className="mb-8" style={{ order: metricsDesign.sectionOrder.indexOf("academicActivity") }}><h2 className="mb-4 text-lg font-semibold" style={sectionHeadingStyle}>{metricsDesign.sectionLabels.academicActivity}</h2><div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{academicCards.map((card, index) => <StatCard key={String(card.label)} {...configuredCard(card, "academic")} delay={index * 30}/>)}</div><div className="mt-6 grid md:grid-cols-2 gap-6">
        <div className={`scholarivo-metrics-card glass-card rounded-xl p-6 ${metricAnimationClass}`} style={metricStyle}>
          <h2 className="text-xl font-bold mb-4">Research Areas</h2>
          <div className="flex flex-wrap gap-2">
            {scholarProfile.researchAreas ? 
              scholarProfile.researchAreas.map((area: string) => (
                <Badge key={area} variant="secondary" className="text-sm py-1.5 px-3">{area}</Badge>
              )) : 
              ["Finance", "ESG", "Working Capital Management", "Financial Innovation", "AI for Research"].map((area) => (
                <Badge key={area} variant="secondary" className="text-sm py-1.5 px-3">{area}</Badge>
              ))
            }
          </div>
        </div>
        <div className={`scholarivo-metrics-card glass-card rounded-xl p-6 ${metricAnimationClass}`} style={metricStyle}>
          <h2 className="text-xl font-bold mb-4">Collaboration Countries</h2>
          <div className="flex flex-wrap gap-2">
            {researchMetrics.collaborationCountries && researchMetrics.collaborationCountries.map((country: string) => (
              <Badge key={country} variant="outline" className="text-sm py-1.5 px-3">{country}</Badge>
            ))}
          </div>
        </div>
      </div></div>}

      {/* Citation Growth Chart Card (Reduced Spacing, Standalone Title Removed) */}
      {metricsDesign.showCitationGrowth && <div className="mt-8" style={{ order: metricsDesign.sectionOrder.indexOf("citationGrowth") }}>
        <div className={`scholarivo-metrics-card glass-card rounded-xl p-6 ${metricAnimationClass}`} style={metricStyle}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-3">
            <div>
              <h3 className="text-lg font-bold" style={sectionHeadingStyle}>{metricsDesign.sectionLabels.citationGrowth}</h3>
              <p className="text-sm text-muted-foreground mt-1">Comparing yearly Google Scholar and Scopus citations</p>
            </div>
            
            {/* Chart Type Selector Dots */}
            <div className="flex items-center gap-2" aria-label="Select chart type">
              <button 
                onClick={() => handleChartTypeChange("line")}
                className={`w-3 h-3 rounded-full transition-all duration-200 ${chartType === "line" ? "bg-[#173B8F] scale-110" : "bg-slate-200 hover:bg-slate-300"}`}
                title="Line"
                aria-label="Line"
              />
              <button 
                onClick={() => handleChartTypeChange("area")}
                className={`w-3 h-3 rounded-full transition-all duration-200 ${chartType === "area" ? "bg-[#173B8F] scale-110" : "bg-slate-200 hover:bg-slate-300"}`}
                title="Area"
                aria-label="Area"
              />
              <button 
                onClick={() => handleChartTypeChange("bar")}
                className={`w-3 h-3 rounded-full transition-all duration-200 ${chartType === "bar" ? "bg-[#173B8F] scale-110" : "bg-slate-200 hover:bg-slate-300"}`}
                title="Bar"
                aria-label="Bar"
              />
            </div>
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={1} initialDimension={{ width: 1, height: 1 }}>
              {renderChart()}
            </ResponsiveContainer>
          </div>
          <div className="flex items-start gap-2 mt-6 rounded-lg bg-muted/50 border border-border p-3">
            <Info className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground">
              Yearly citation values are manually entered in the admin Research Metrics page. Current year values may be partial.
            </p>
          </div>
        </div>
      </div>}
      </div>
    </div>
  );
}

function BriefcaseIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
      <rect width="20" height="14" x="2" y="6" rx="2" />
    </svg>
  );
}
