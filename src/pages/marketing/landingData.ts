export const landingNavItems = [
  { label: "Features", href: "#features" },
  { label: "Publications", href: "#publications" },
  { label: "Quality", href: "#publication-quality" },
  { label: "Community", href: "#research-community" },
  { label: "Import Sources", href: "#import-sources" },
  { label: "How It Works", href: "#how-it-works" },
] as const;

export const demoPublications = [
  {
    id: "sustainable-finance-resilience",
    title: "Sustainable Finance and Corporate Resilience in Emerging Markets",
    field: "Finance",
    journal: "Journal of Sustainable Finance",
    year: 2025,
    citations: 86,
    fwci: 2.4,
    reads: 4820,
    source: "Scopus",
    quartile: "Q1",
  },
  {
    id: "digital-transformation-agility",
    title: "Digital Transformation and Strategic Agility in Global Firms",
    field: "Strategic Management",
    journal: "International Journal of Strategic Management",
    year: 2024,
    citations: 72,
    fwci: 2.1,
    reads: 4190,
    source: "Web of Science",
    quartile: "Q1",
  },
  {
    id: "telemedicine-rural-outcomes",
    title: "Telemedicine Adoption and Patient Outcomes in Rural Communities",
    field: "Healthcare",
    journal: "Journal of Digital Health Research",
    year: 2025,
    citations: 94,
    fwci: 2.7,
    reads: 5360,
    source: "Scopus",
    quartile: "Q1",
  },
  {
    id: "fintech-household-resilience",
    title: "Financial Technology and Household Financial Resilience",
    field: "Finance",
    journal: "International Review of Financial Technology",
    year: 2024,
    citations: 67,
    fwci: 1.9,
    reads: 3780,
    source: "Scopus",
    quartile: "Q1",
  },
  {
    id: "leadership-climate-innovation",
    title: "Leadership Climate and Employee Innovation in Hybrid Workplaces",
    field: "Strategic Management",
    journal: "Journal of Organisational Studies",
    year: 2025,
    citations: 58,
    fwci: 1.8,
    reads: 3410,
    source: "Web of Science",
    quartile: "Q2",
  },
  {
    id: "ai-cardiovascular-risk",
    title: "Artificial Intelligence for Early Cardiovascular Risk Assessment",
    field: "Healthcare",
    journal: "Journal of Medical Artificial Intelligence",
    year: 2025,
    citations: 103,
    fwci: 2.9,
    reads: 6140,
    source: "Scopus",
    quartile: "Q1",
  },
] as const;

export const citationGrowth = [
  { year: "2015", citations: 40 },
  { year: "2016", citations: 120 },
  { year: "2017", citations: 260 },
  { year: "2018", citations: 470 },
  { year: "2019", citations: 720 },
  { year: "2020", citations: 980 },
  { year: "2021", citations: 1220 },
  { year: "2022", citations: 1460 },
  { year: "2023", citations: 1660 },
  { year: "2024", citations: 1842 },
] as const;

export const quartiles = [
  {
    key: "Q1",
    title: "First Quartile",
    percentage: 50,
    citations: 1180,
    publications: 28,
    description: "Top 25% of journals in their field by impact.",
    color: "#2563eb",
  },
  {
    key: "Q2",
    title: "Second Quartile",
    percentage: 29,
    citations: 452,
    publications: 16,
    description: "Upper-middle ranked journals in the 25–50% range.",
    color: "#22c55e",
  },
  {
    key: "Q3",
    title: "Third Quartile",
    percentage: 14,
    citations: 148,
    publications: 8,
    description: "Lower-middle ranked journals in the 50–75% range.",
    color: "#f59e0b",
  },
  {
    key: "Q4",
    title: "Fourth Quartile",
    percentage: 7,
    citations: 62,
    publications: 4,
    description: "Emerging journals in the 75–100% range.",
    color: "#ef4444",
  },
] as const;

export const demoScholars = [
  {
    id: "ethan-walker",
    name: "Dr. Ethan Walker",
    initials: "EW",
    institution: "Stanford University",
    country: "United States",
    role: "Professor of Strategic Management",
    topics: ["Strategic Management", "Innovation"],
    hIndex: 64,
    publications: 214,
  },
  {
    id: "emily-carter",
    name: "Dr. Emily Carter",
    initials: "EC",
    institution: "University of Oxford",
    country: "United Kingdom",
    role: "Professor of Public Health",
    topics: ["Public Health", "Health Analytics"],
    hIndex: 71,
    publications: 236,
  },
  {
    id: "li-wei",
    name: "Dr. Li Wei",
    initials: "LW",
    institution: "Tsinghua University",
    country: "China",
    role: "Professor of Artificial Intelligence",
    topics: ["Artificial Intelligence", "Data Science"],
    hIndex: 69,
    publications: 228,
  },
] as const;

export const topicFilters = [
  "All topics",
  "Strategic Management",
  "Innovation",
  "Public Health",
  "Health Analytics",
  "Artificial Intelligence",
  "Data Science",
] as const;

export const networkNodes = [
  { id: "hub", name: "Scholarivo", field: "Collaboration", x: 350, y: 178, central: true },
  { id: "ethan-walker", name: "Ethan Walker", field: "Strategic Management", x: 120, y: 80 },
  { id: "emily-carter", name: "Emily Carter", field: "Public Health", x: 350, y: 55 },
  { id: "li-wei", name: "Li Wei", field: "Artificial Intelligence", x: 580, y: 85 },
  { id: "jordan-miles", name: "Jordan Miles", field: "Innovation", x: 105, y: 270 },
  { id: "sofia-khan", name: "Sofia Khan", field: "Health Analytics", x: 270, y: 310 },
  { id: "adrian-reed", name: "Adrian Reed", field: "Data Science", x: 460, y: 305 },
  { id: "nadia-brooks", name: "Nadia Brooks", field: "Collaboration", x: 600, y: 255 },
] as const;

export const networkLinks = [
  ["hub", "ethan-walker"],
  ["hub", "emily-carter"],
  ["hub", "li-wei"],
  ["hub", "jordan-miles"],
  ["hub", "sofia-khan"],
  ["hub", "adrian-reed"],
  ["hub", "nadia-brooks"],
  ["ethan-walker", "li-wei"],
  ["emily-carter", "adrian-reed"],
  ["jordan-miles", "sofia-khan"],
  ["li-wei", "nadia-brooks"],
] as const;

export const importSources = [
  {
    name: "ORCID",
    mark: "iD",
    accent: "#a6ce39",
    description: "Bring researcher identity details and publication records from ORCID.",
  },
  {
    name: "Google Scholar CSV",
    mark: "GS",
    accent: "#4285f4",
    description: "Add publication metadata from an exported Google Scholar CSV file.",
  },
  {
    name: "Scopus CSV",
    mark: "Sc",
    accent: "#e9711c",
    description: "Add indexed publication records and citation information from a Scopus export.",
  },
  {
    name: "DOI List",
    mark: "DOI",
    accent: "#d69d00",
    description: "Retrieve publication metadata from DOI records.",
  },
  {
    name: "BibTeX / RIS",
    mark: "TeX",
    accent: "#1768eb",
    description: "Add publication records exported from reference-management software.",
  },
] as const;

export const workflowSteps = [
  {
    title: "Create your profile",
    description: "Set up your academic identity, affiliation, biography, research interests and professional links.",
  },
  {
    title: "Add your research",
    description: "Add publications manually, through DOI metadata, or with supported research import formats.",
  },
  {
    title: "Present your impact",
    description: "Showcase citation indicators, journal quality information and research achievements clearly.",
  },
  {
    title: "Share and connect",
    description: "Publish your profile, share your work and help researchers discover your expertise.",
  },
] as const;
