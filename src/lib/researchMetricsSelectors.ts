export type MetricOrigin = "Synced" | "Imported" | "Derived" | "Manual";

const text = (value: unknown) => String(value ?? "").trim().toLowerCase();
export function getPublishedPublications(publications: any[]) {
  return getSharedPublishedPublications(publications);
}

export function getOngoingProjectCount(projects: any[]) {
  return projects.filter(project => ["ongoing", "active", "in progress"].includes(text(project.status))).length;
}

export function getCompletedProjectCount(projects: any[]) {
  return projects.filter(project => text(project.status) === "completed").length;
}

export function getSupervisionCount(teaching: any[]) {
  return teaching.filter(record => text(record.type).includes("supervision") || text(record.category).includes("supervision")).length;
}

export interface PublicationQualityCounts {
  scopus: number; wos: number; scie: number; ssci: number; esci: number; ahci: number;
  abs1: number; abs2: number; abs3: number; abs4: number; abs4Star: number;
  q1: number; q2: number; q3: number; q4: number; unranked: number;
  abdcAStar: number; abdcA: number; abdcB: number; abdcC: number;
  peerReviewed: number; openAccess: number; goldOA: number; greenOA: number; unresolved: number;
}

type QualityResolution = { scopus?: boolean; quartile?: string; currentSjr?: { quartile?: string }; wosCoverage?: boolean; wosIndexes?: string[]; abdcRank?: string; absGrade?: string; peerReviewed?: boolean; openAccess?: boolean; openAccessType?: string; unresolved?: boolean };

export function derivePublicationQuality(publications: any[], resolutions?: Map<string | number, QualityResolution>): PublicationQualityCounts {
  const published = getPublishedPublications(publications);
  const count = (predicate: (publication: any, resolution?: QualityResolution) => boolean) => published.filter(publication => predicate(publication, resolutions?.get(publication.id))).length;
  const oa = (publication: any) => text(publication.openAccessType ?? publication.openAccess ?? publication.oaStatus);
  return {
    scopus: count((_p, r) => r?.scopus === true),
    wos: count((_p, r) => r?.wosCoverage === true),
    scie: count((_p, r) => r?.wosIndexes?.includes("SCIE") === true),
    ssci: count((_p, r) => r?.wosIndexes?.includes("SSCI") === true),
    esci: count((_p, r) => r?.wosIndexes?.includes("ESCI") === true),
    ahci: count((_p, r) => r?.wosIndexes?.includes("AHCI") === true),
    abs1: count((_p, r) => r?.absGrade === "1"), abs2: count((_p, r) => r?.absGrade === "2"), abs3: count((_p, r) => r?.absGrade === "3"),
    abs4: count((_p, r) => r?.absGrade === "4"), abs4Star: count((_p, r) => r?.absGrade === "4*"),
    q1: count((_p, r) => r?.quartile === "Q1"), q2: count((_p, r) => r?.quartile === "Q2"),
    q3: count((_p, r) => r?.quartile === "Q3"), q4: count((_p, r) => r?.quartile === "Q4"),
    unranked: count((_p, r) => !["Q1", "Q2", "Q3", "Q4"].includes(r?.quartile || "")),
    abdcAStar: count((_p, r) => ["A*", "A-STAR"].includes(r?.abdcRank || "")), abdcA: count((_p, r) => r?.abdcRank === "A"),
    abdcB: count((_p, r) => r?.abdcRank === "B"), abdcC: count((_p, r) => r?.abdcRank === "C"),
    peerReviewed: count((p, r) => r?.peerReviewed ?? (p.peerReviewed === true || text(p.reviewStatus) === "peer reviewed")),
    openAccess: count((p, r) => r?.openAccess ?? (p.openAccess === true || Boolean(oa(p)))),
    goldOA: count((p, r) => (r?.openAccessType || oa(p)).includes("gold")), greenOA: count((p, r) => (r?.openAccessType || oa(p)).includes("green")),
    unresolved: count((p, r) => r?.unresolved ?? ["unresolved", "uncertain", "pending"].includes(text(p.journalMatchStatus))),
  };
}

export function formatMetricDate(value?: string | null) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}
import { getPublishedPublications as getSharedPublishedPublications } from "@/lib/publicPublicationSelectors";
