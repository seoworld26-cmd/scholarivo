import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  Globe2,
  GraduationCap,
  HeartHandshake,
  MapPin,
  Menu,
  Network,
  Quote,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  citationGrowth,
  demoPublications,
  demoScholars,
  importSources,
  landingNavItems,
  networkLinks,
  networkNodes,
  quartiles,
  topicFilters,
  workflowSteps,
} from "./landingData";
import "./marketingLandingPage.css";

const numberFormatter = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

const footerColumns = [
  {
    heading: "Product",
    links: [
      { label: "Features", href: "#features" },
      { label: "Research Metrics", href: "#research-insights" },
      { label: "Community", href: "#research-community" },
      { label: "Import and Export", href: "#import-sources" },
      { label: "Pricing" },
    ],
  },
  {
    heading: "Resources",
    links: [
      { label: "Help Centre" },
      { label: "Guides" },
      { label: "Articles" },
      { label: "Newsletter", href: "#newsletter" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "About Scholarivo", href: "#hero" },
      { label: "Contact" },
      { label: "Privacy Policy" },
      { label: "Terms of Service" },
    ],
  },
] as const;

function useLandingSeo() {
  useEffect(() => {
    const title = "Build Your Academic Profile and Showcase Research | Scholarivo";
    const description =
      "Build a professional academic profile, showcase publications, present citation and journal quality indicators, and strengthen the visibility of your research with Scholarivo.";
    const previousTitle = document.title;
    const touched: Array<{ element: HTMLMetaElement | HTMLLinkElement; previous: string | null; created: boolean }> = [];

    document.title = title;

    const setMeta = (selector: string, attributes: Record<string, string>) => {
      let element = document.head.querySelector<HTMLMetaElement>(selector);
      const created = !element;
      if (!element) {
        element = document.createElement("meta");
        document.head.appendChild(element);
      }
      const previous = element.getAttribute("content");
      Object.entries(attributes).forEach(([key, value]) => element!.setAttribute(key, value));
      touched.push({ element, previous, created });
    };

    setMeta('meta[name="description"]', { name: "description", content: description });
    setMeta('meta[property="og:title"]', { property: "og:title", content: "Build Your Academic Presence with Scholarivo" });
    setMeta('meta[property="og:description"]', { property: "og:description", content: description });
    setMeta('meta[property="og:type"]', { property: "og:type", content: "website" });
    setMeta('meta[property="og:url"]', { property: "og:url", content: window.location.origin + "/" });

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const canonicalCreated = !canonical;
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    const previousCanonical = canonical.getAttribute("href");
    canonical.href = window.location.origin + "/";
    touched.push({ element: canonical, previous: previousCanonical, created: canonicalCreated });

    const jsonLd = document.createElement("script");
    jsonLd.type = "application/ld+json";
    jsonLd.dataset.scholarivoLanding = "true";
    jsonLd.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Scholarivo",
      url: window.location.origin + "/",
      description,
      inLanguage: "en",
    }).replace(/</g, "\\u003c");
    document.head.appendChild(jsonLd);

    return () => {
      document.title = previousTitle;
      touched.forEach(({ element, previous, created }) => {
        if (created) element.remove();
        else if (previous === null) element.removeAttribute(element instanceof HTMLLinkElement ? "href" : "content");
        else element.setAttribute(element instanceof HTMLLinkElement ? "href" : "content", previous);
      });
      jsonLd.remove();
    };
  }, []);
}

function Brand({ light = false }: { light?: boolean }) {
  return (
    <span className="slp-brand">
      <span className="slp-brand-mark">
        <img src="/brand/scholarivo-official-logo.png" alt="" width="36" height="36" />
      </span>
      <span className={light ? "slp-brand-name slp-brand-name-light" : "slp-brand-name"}>Scholarivo</span>
    </span>
  );
}

function LandingHeader() {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const firstLink = drawerRef.current?.querySelector<HTMLElement>("a");
    firstLink?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        requestAnimationFrame(() => toggleRef.current?.focus());
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusable = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>('a, button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.classList.add("slp-menu-open");
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("slp-menu-open");
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <header className="slp-header">
      <div className="slp-shell slp-header-inner">
        <a href="#hero" className="slp-logo-link" aria-label="Scholarivo homepage">
          <Brand light />
        </a>
        <nav className="slp-desktop-nav" aria-label="Landing page">
          {landingNavItems.map((item) => (
            <a key={item.label} href={item.href}>{item.label}</a>
          ))}
        </nav>
        <div className="slp-header-actions">
          <Link className="slp-login-link" to="/auth/signin">Log in</Link>
          <Link className="slp-button slp-button-primary slp-button-small" to="/auth/signup">Get Started</Link>
        </div>
        <button
          ref={toggleRef}
          type="button"
          className="slp-menu-toggle"
          aria-expanded={open}
          aria-controls="slp-mobile-menu"
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          onClick={() => setOpen((current) => !current)}
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>
      {open && (
        <div ref={drawerRef} id="slp-mobile-menu" className="slp-mobile-menu">
          <nav aria-label="Mobile landing page navigation">
            {landingNavItems.map((item) => (
              <a key={item.label} href={item.href} onClick={close}>{item.label}</a>
            ))}
          </nav>
          <Link className="slp-button slp-button-outline-light" to="/auth/signin" onClick={close}>Log in</Link>
          <Link className="slp-button slp-button-primary" to="/auth/signup" onClick={close}>Get Started</Link>
        </div>
      )}
    </header>
  );
}

function HeroSection() {
  const [activeTab, setActiveTab] = useState<"Overview" | "Publications" | "Impact">("Overview");
  const tabContent = {
    Overview: [["Finance", 64], ["Corporate Finance", 52], ["FinTech", 38], ["Sustainable Finance", 31]],
    Publications: [["Journal Articles", 72], ["Book Chapters", 44], ["Conference Papers", 29], ["Working Papers", 18]],
    Impact: [["Citation Growth", 81], ["Field Visibility", 67], ["Collaboration", 58], ["Recent Activity", 46]],
  } as const;

  return (
    <section id="hero" className="slp-hero slp-scroll-anchor" aria-labelledby="slp-hero-heading">
      <div className="slp-network-background" aria-hidden="true" />
      <div className="slp-shell slp-hero-grid">
        <div className="slp-hero-copy">
          <span className="slp-eyebrow slp-eyebrow-dark"><Sparkles aria-hidden="true" /> Academic identity, amplified</span>
          <h1 id="slp-hero-heading">Build Your <span>Academic Presence</span> with Scholarivo</h1>
          <p>Create a professional profile, showcase your publications, understand your impact, and connect with the global research community in one clear platform.</p>
          <div className="slp-hero-actions">
            <Link className="slp-button slp-button-primary" to="/auth/signup">Create Your Free Profile <ArrowRight aria-hidden="true" /></Link>
            <a className="slp-button slp-button-outline-light" href="#features">Explore Features</a>
          </div>
          <ul className="slp-trust-list">
            <li><Globe2 aria-hidden="true" /> Built for researchers worldwide</li>
            <li><ShieldCheck aria-hidden="true" /> Secure and researcher-first</li>
            <li><CheckCircle2 aria-hidden="true" /> Clear, professional presentation</li>
          </ul>
        </div>

        <article className="slp-profile-demo" aria-label="Illustrative Scholarivo scholar profile">
          <span className="slp-demo-label">Illustrative profile</span>
          <div className="slp-profile-head">
            <span className="slp-avatar"><GraduationCap aria-hidden="true" /></span>
            <div>
              <h2>Dr. Alex Morgan</h2>
              <p>Associate Professor of Finance</p>
              <span><Building2 aria-hidden="true" /> Global University</span>
              <span><MapPin aria-hidden="true" /> United Kingdom</span>
            </div>
            <div className="slp-profile-indexes">
              <strong>18 <small>H-index</small></strong>
              <strong>27 <small>i10-index</small></strong>
            </div>
          </div>
          <div className="slp-profile-tags">
            {["Finance", "Corporate Finance", "Sustainable Finance", "FinTech"].map((tag) => <span key={tag}>{tag}</span>)}
          </div>
          <div className="slp-tablist" role="tablist" aria-label="Illustrative profile sections">
            {(["Overview", "Publications", "Impact"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => setActiveTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="slp-mini-metrics">
            {[["Publications", "56"], ["Citations", "1,842"], ["H-index", "18"], ["Co-authors", "24"]].map(([label, value]) => (
              <div key={label}><strong>{value}</strong><span>{label}</span></div>
            ))}
          </div>
          <div className="slp-area-list" role="tabpanel" aria-label={`${activeTab} demonstration`}>
            {tabContent[activeTab].map(([label, value]) => (
              <div key={label}>
                <span>{label}<b>{value}%</b></span>
                <i><em style={{ width: `${value}%` }} /></i>
              </div>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}

function GlobalStats() {
  const stats = [
    { icon: BookOpen, value: "125K+", label: "Publications managed" },
    { icon: Quote, value: "2.8M+", label: "Citations tracked" },
    { icon: Users, value: "85K+", label: "Scholar profiles" },
    { icon: Award, value: "32K+", label: "Q1 articles" },
  ];
  return (
    <section className="slp-stats" aria-labelledby="slp-stats-heading">
      <div className="slp-shell">
        <div className="slp-section-intro slp-section-intro-center">
          <span className="slp-eyebrow">Demonstration scale</span>
          <h2 id="slp-stats-heading">A global view of academic achievement</h2>
          <p>Illustrative marketing figures showing the scale Scholarivo is designed to support.</p>
        </div>
        <div className="slp-stat-grid">
          {stats.map(({ icon: Icon, value, label }) => (
            <article key={label}><Icon aria-hidden="true" /><strong>{value}</strong><span>{label}</span></article>
          ))}
        </div>
      </div>
    </section>
  );
}

function PublicationsShowcase() {
  const [perPage, setPerPage] = useState(1);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const update = () => setPerPage(window.innerWidth >= 900 ? 3 : window.innerWidth >= 640 ? 2 : 1);
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);

  const pageCount = Math.ceil(demoPublications.length / perPage);
  useEffect(() => setPage((current) => Math.min(current, pageCount - 1)), [pageCount]);
  const visible = demoPublications.slice(page * perPage, page * perPage + perPage);

  const move = (direction: number) => setPage((current) => (current + direction + pageCount) % pageCount);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") move(-1);
    if (event.key === "ArrowRight") move(1);
  };

  return (
    <section id="publications" className="slp-section slp-scroll-anchor slp-publications" aria-labelledby="slp-publications-heading">
      <div className="slp-shell">
        <div className="slp-section-row">
          <div className="slp-section-intro">
            <span className="slp-eyebrow">Publications</span>
            <h2 id="slp-publications-heading">Present Research with Context and Credibility</h2>
            <p>Six illustrative records demonstrate how finance, strategy and healthcare scholarship can be presented.</p>
          </div>
          <div className="slp-carousel-controls">
            <button type="button" onClick={() => move(-1)} aria-label="Previous publications"><ArrowLeft aria-hidden="true" /></button>
            <button type="button" onClick={() => move(1)} aria-label="Next publications"><ArrowRight aria-hidden="true" /></button>
          </div>
        </div>
        <div
          className="slp-carousel"
          role="region"
          aria-roledescription="carousel"
          aria-label="Illustrative publications"
          tabIndex={0}
          onKeyDown={onKeyDown}
        >
          <div className="slp-publication-grid">
            {visible.map((publication) => (
              <article key={publication.id} className="slp-publication-card">
                <div className="slp-card-topline">
                  <span>{publication.field}</span>
                  <b className={`slp-quartile slp-${publication.quartile.toLowerCase()}`}>{publication.quartile}</b>
                </div>
                <h3>{publication.title}</h3>
                <p>{publication.journal} · {publication.year}</p>
                <div className="slp-publication-meta">
                  <span><strong>{publication.citations}</strong> Citations</span>
                  <span><strong>{publication.fwci}</strong> FWCI</span>
                  <span><strong>{numberFormatter.format(publication.reads)}</strong> Reads</span>
                </div>
                <small>{publication.source} · Illustrative publication</small>
              </article>
            ))}
          </div>
        </div>
        <div className="slp-carousel-dots" aria-label="Choose publication slide">
          {Array.from({ length: pageCount }, (_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Show publication slide ${index + 1}`}
              aria-current={page === index ? "true" : undefined}
              onClick={() => setPage(index)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function ResearchImpact() {
  const [chartType, setChartType] = useState<"line" | "bar">("line");
  const [range, setRange] = useState("10");
  const [activeQuartile, setActiveQuartile] = useState("Q1");
  const chartData = useMemo(() => range === "5" ? citationGrowth.slice(-5) : range === "all" ? citationGrowth : citationGrowth.slice(-10), [range]);
  const activeQuartileData = quartiles.find((item) => item.key === activeQuartile) ?? quartiles[0];

  return (
    <section id="features" className="slp-section slp-scroll-anchor slp-impact" aria-labelledby="slp-impact-heading">
      <div id="research-insights" className="slp-shell slp-scroll-anchor">
        <div className="slp-section-intro">
          <span className="slp-eyebrow">Research impact</span>
          <h2 id="slp-impact-heading">See Your Research Impact Clearly</h2>
          <p>Responsive, illustrative visualisations show how Scholarivo can explain citation growth and publication quality.</p>
        </div>
        <div className="slp-impact-grid">
          <article className="slp-chart-card" aria-labelledby="slp-citation-chart-title">
            <div className="slp-chart-heading">
              <div><h3 id="slp-citation-chart-title">Citation growth</h3><p>Illustrative citations by year</p></div>
              <label>Time range
                <select value={range} onChange={(event) => setRange(event.target.value)}>
                  <option value="5">Last 5 years</option>
                  <option value="10">Last 10 years</option>
                  <option value="all">All time</option>
                </select>
              </label>
            </div>
            <div className="slp-segmented" aria-label="Citation chart style">
              <button type="button" aria-pressed={chartType === "line"} onClick={() => setChartType("line")}>Line</button>
              <button type="button" aria-pressed={chartType === "bar"} onClick={() => setChartType("bar")}>Bar</button>
            </div>
            <div className="slp-chart-frame" role="img" aria-label={`Citation ${chartType} chart from ${chartData[0].year} to ${chartData[chartData.length - 1].year}, rising to 1,842 citations.`}>
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
                initialDimension={{ width: 600, height: 285 }}
              >
                {chartType === "line" ? (
                  <LineChart data={chartData} margin={{ top: 12, right: 12, left: -18, bottom: 2 }}>
                    <CartesianGrid stroke="#e3e9f2" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="year" tick={{ fill: "#526176", fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fill: "#526176", fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Line type="monotone" dataKey="citations" stroke="#1768eb" strokeWidth={3} dot={{ r: 3, fill: "#1768eb" }} activeDot={{ r: 6 }} />
                  </LineChart>
                ) : (
                  <BarChart data={chartData} margin={{ top: 12, right: 12, left: -18, bottom: 2 }}>
                    <CartesianGrid stroke="#e3e9f2" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="year" tick={{ fill: "#526176", fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fill: "#526176", fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Bar dataKey="citations" fill="#1768eb" radius={[6, 6, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </article>

          <article className="slp-chart-card" aria-labelledby="slp-donut-title">
            <div className="slp-chart-heading"><div><h3 id="slp-donut-title">Publications by quartile</h3><p>Illustrative portfolio of 56 publications</p></div></div>
            <div className="slp-donut-layout">
              <div className="slp-donut-frame" role="img" aria-label="Donut chart: 28 Q1, 16 Q2, 8 Q3 and 4 Q4 publications.">
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                  minWidth={0}
                  initialDimension={{ width: 260, height: 245 }}
                >
                  <PieChart>
                    <Tooltip />
                    <Pie data={quartiles} dataKey="publications" nameKey="key" innerRadius="58%" outerRadius="82%" paddingAngle={3}>
                      {quartiles.map((item) => <Cell key={item.key} fill={item.color} stroke={activeQuartile === item.key ? "#061a3b" : "#fff"} strokeWidth={activeQuartile === item.key ? 3 : 1} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <span className="slp-donut-total"><strong>56</strong>Publications</span>
              </div>
              <div className="slp-donut-legend" aria-label="Select a quartile">
                {quartiles.map((item) => (
                  <button key={item.key} type="button" aria-pressed={activeQuartile === item.key} onClick={() => setActiveQuartile(item.key)}>
                    <i style={{ background: item.color }} /><span>{item.key}</span><strong>{item.publications}</strong>
                  </button>
                ))}
              </div>
            </div>
            <p className="slp-chart-note"><strong>{activeQuartileData.key}: {activeQuartileData.publications} publications.</strong> {activeQuartileData.description}</p>
          </article>
        </div>
      </div>
    </section>
  );
}

function QuartileSection() {
  return (
    <section id="publication-quality" className="slp-section slp-scroll-anchor" aria-labelledby="slp-quality-heading">
      <div className="slp-shell">
        <div className="slp-section-intro slp-section-intro-center">
          <span className="slp-eyebrow">Publication quality</span>
          <h2 id="slp-quality-heading">Understand Quality by Journal Quartile</h2>
          <p>Consistent Q1–Q4 presentation makes an illustrative publication portfolio easier to understand.</p>
        </div>
        <div className="slp-quartile-grid">
          {quartiles.map((item) => (
            <article key={item.key} style={{ "--slp-quartile-color": item.color } as CSSProperties}>
              <span className="slp-quartile-icon"><Award aria-hidden="true" /></span>
              <b>{item.key}</b>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <dl><div><dt>Publications</dt><dd>{item.publications}</dd></div><div><dt>Citations</dt><dd>{item.citations.toLocaleString()}</dd></div></dl>
              <i><em style={{ width: `${item.percentage}%` }} /></i>
              <small>{item.percentage}% of this illustrative portfolio</small>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function CollaborationNetwork() {
  const [selected, setSelected] = useState("hub");
  const selectedNode = networkNodes.find((node) => node.id === selected) ?? networkNodes[0];
  const nodeById = new Map(networkNodes.map((node) => [node.id, node]));
  const chooseNode = (nodeId: string) => setSelected(nodeId);

  return (
    <article className="slp-network-card" aria-labelledby="slp-network-title">
      <div className="slp-network-heading">
        <div><h3 id="slp-network-title">Collaboration network</h3><p>Illustrative network — select a node to inspect it.</p></div>
        <Network aria-hidden="true" />
      </div>
      <svg className="slp-network-svg" viewBox="0 0 700 360" role="img" aria-labelledby="slp-network-svg-title slp-network-svg-desc">
        <title id="slp-network-svg-title">Illustrative scholar collaboration network</title>
        <desc id="slp-network-svg-desc">A central Scholarivo hub connected to seven fictional scholar nodes.</desc>
        {networkLinks.map(([sourceId, targetId]) => {
          const source = nodeById.get(sourceId)!;
          const target = nodeById.get(targetId)!;
          return <line key={`${sourceId}-${targetId}`} x1={source.x} y1={source.y} x2={target.x} y2={target.y} />;
        })}
        {networkNodes.map((node) => (
          <g
            key={node.id}
            className={selected === node.id ? "is-selected" : undefined}
            data-network-node-id={node.id}
            role="button"
            tabIndex={0}
            aria-pressed={selected === node.id}
            aria-label={`${node.name}, ${node.field}, illustrative network node`}
            onPointerDown={(event) => {
              event.stopPropagation();
              chooseNode(node.id);
            }}
            onClick={() => chooseNode(node.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                chooseNode(node.id);
              }
            }}
          >
            <rect className="slp-network-hit-target" x={node.x - 48} y={node.y - 36} width={96} height={96} rx={26} />
            <circle cx={node.x} cy={node.y} r={"central" in node && node.central ? 28 : 22} />
            {"central" in node && node.central ? (
              <path d={`M ${node.x - 10} ${node.y} L ${node.x} ${node.y - 9} L ${node.x + 10} ${node.y} L ${node.x} ${node.y + 9} Z`} />
            ) : (
              <text x={node.x} y={node.y + 4} textAnchor="middle">{node.name.split(" ").map((part) => part[0]).join("")}</text>
            )}
            {!("central" in node && node.central) && <text className="slp-node-label" x={node.x} y={node.y + 39} textAnchor="middle">{node.name}</text>}
          </g>
        ))}
      </svg>
      <div className="slp-network-selection" aria-live="polite"><strong>{selectedNode.name}</strong><span>{selectedNode.field}</span></div>
    </article>
  );
}

function CommunitySection() {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("All topics");
  const [preview, setPreview] = useState<string | null>(null);
  const visibleScholars = demoScholars.filter((scholar) => {
    const matchesTopic = topic === "All topics" || (scholar.topics as readonly string[]).includes(topic);
    const haystack = `${scholar.name} ${scholar.institution} ${scholar.country} ${scholar.topics.join(" ")}`.toLowerCase();
    return matchesTopic && haystack.includes(query.trim().toLowerCase());
  });

  return (
    <section id="research-community" className="slp-section slp-scroll-anchor slp-community" aria-labelledby="slp-community-heading">
      <div className="slp-shell">
        <div className="slp-section-intro slp-section-intro-light">
          <span className="slp-eyebrow slp-eyebrow-dark">Community and collaboration</span>
          <h2 id="slp-community-heading">Discover Expertise Across a Global Research Community</h2>
          <p>Search fictional demonstration profiles and explore an illustrative collaboration network without touching real scholar data.</p>
        </div>
        <div className="slp-community-layout">
          <div>
            <label className="slp-search">
              <Search aria-hidden="true" />
              <span className="sr-only">Search demonstration scholars</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search demo scholars, institutions or topics" />
            </label>
            <div className="slp-topic-list" aria-label="Filter demonstration scholars by topic">
              {topicFilters.map((item) => (
                <button key={item} type="button" aria-pressed={topic === item} onClick={() => setTopic(item)}>{item}</button>
              ))}
            </div>
            <div className="slp-scholar-grid">
              {visibleScholars.map((scholar) => (
                <article key={scholar.id} className="slp-scholar-card">
                  <div className="slp-scholar-head"><span>{scholar.initials}</span><div><h3>{scholar.name}</h3><p>{scholar.role}</p></div></div>
                  <p><Building2 aria-hidden="true" /> {scholar.institution}</p>
                  <p><MapPin aria-hidden="true" /> {scholar.country}</p>
                  <div>{scholar.topics.map((item) => <span key={item}>{item}</span>)}</div>
                  <dl><div><dt>H-index</dt><dd>{scholar.hIndex}</dd></div><div><dt>Publications</dt><dd>{scholar.publications}</dd></div></dl>
                  <button type="button" onClick={() => setPreview(preview === scholar.id ? null : scholar.id)} aria-expanded={preview === scholar.id}>
                    {preview === scholar.id ? "Close preview" : "Preview demo profile"}
                  </button>
                  {preview === scholar.id && <small>This is an illustrative preview only. It is not a Scholarivo account.</small>}
                </article>
              ))}
              {!visibleScholars.length && <p className="slp-empty-state">No illustrative scholars match these filters.</p>}
            </div>
          </div>
          <CollaborationNetwork />
        </div>
      </div>
    </section>
  );
}

function ImportSources() {
  return (
    <section id="import-sources" className="slp-section slp-scroll-anchor" aria-labelledby="slp-import-heading">
      <div className="slp-shell">
        <div className="slp-section-intro slp-section-intro-center">
          <span className="slp-eyebrow">Import sources</span>
          <h2 id="slp-import-heading">Bring Research from the Sources You Already Use</h2>
          <p>These informational cards describe supported workflows available inside the authenticated Scholarivo application.</p>
        </div>
        <div className="slp-import-grid">
          {importSources.map((source) => (
            <article key={source.name}>
              <span style={{ "--slp-source-color": source.accent } as CSSProperties}>{source.mark}</span>
              <h3>{source.name}</h3>
              <p>{source.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const icons = [UserPlus, BookOpen, BarChart3, Share2];
  return (
    <section id="how-it-works" className="slp-section slp-scroll-anchor slp-how" aria-labelledby="slp-how-heading">
      <div className="slp-shell">
        <div className="slp-section-intro slp-section-intro-center">
          <span className="slp-eyebrow">How Scholarivo works</span>
          <h2 id="slp-how-heading">From Academic Work to Visible Impact in Four Steps</h2>
        </div>
        <ol className="slp-step-grid">
          {workflowSteps.map((step, index) => {
            const Icon = icons[index];
            return (
              <li key={step.title}>
                <span className="slp-step-number">{index + 1}</span>
                <span className="slp-step-icon"><Icon aria-hidden="true" /></span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section id="final-cta" className="slp-final-cta slp-scroll-anchor" aria-labelledby="slp-cta-heading">
      <div className="slp-shell">
        <HeartHandshake aria-hidden="true" />
        <h2 id="slp-cta-heading">Ready to Strengthen Your Academic Presence?</h2>
        <p>Create a Scholarivo profile and give your publications, impact and expertise a professional home.</p>
        <div>
          <Link className="slp-button slp-button-primary" to="/auth/signup">Create Your Free Profile <ArrowRight aria-hidden="true" /></Link>
          <a className="slp-button slp-button-outline-light" href="#features">Explore Features</a>
        </div>
      </div>
    </section>
  );
}

function FooterColumn({ column }: { column: (typeof footerColumns)[number] }) {
  const panelId = useId();
  return (
    <details className="slp-footer-column">
      <summary aria-controls={panelId}>{column.heading}<ChevronDown aria-hidden="true" /></summary>
      <nav id={panelId} aria-label={`${column.heading} footer links`}>
        {column.links.map((item) => "href" in item && item.href
          ? <a key={item.label} href={item.href}>{item.label}</a>
          : <span key={item.label} aria-disabled="true">{item.label}</span>)}
      </nav>
    </details>
  );
}

function LandingFooter() {
  return (
    <footer className="slp-footer">
      <div className="slp-shell">
        <div className="slp-footer-grid">
          <div className="slp-footer-about"><Brand light /><p>A modern platform for researchers to present their academic identity, publications and impact clearly.</p></div>
          {footerColumns.map((column) => <FooterColumn key={column.heading} column={column} />)}
          <section id="newsletter" aria-labelledby="slp-newsletter-heading">
            <h2 id="slp-newsletter-heading">Stay updated</h2>
            <p>Scholarivo research updates, researcher resources and product news.</p>
          </section>
        </div>
        <div className="slp-footer-bottom"><span>© 2026 Scholarivo. All rights reserved.</span><span>Academic identity. Research impact. Connection.</span></div>
      </div>
    </footer>
  );
}

export function MarketingLandingPage() {
  useLandingSeo();
  return (
    <div className="slp">
      <a className="slp-skip-link" href="#slp-main">Skip to main content</a>
      <LandingHeader />
      <main id="slp-main">
        <HeroSection />
        <GlobalStats />
        <PublicationsShowcase />
        <ResearchImpact />
        <QuartileSection />
        <CommunitySection />
        <ImportSources />
        <HowItWorks />
        <FinalCta />
      </main>
      <LandingFooter />
    </div>
  );
}
