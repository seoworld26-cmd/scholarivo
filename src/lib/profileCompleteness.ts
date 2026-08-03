export const PROFILE_COMPLETENESS_TASK_KEYS = [
  "personalInformation",
  "affiliations",
  "researchInterests",
  "researchIdentity",
  "portrait",
  "biography",
] as const;

export type ProfileCompletenessTaskKey = typeof PROFILE_COMPLETENESS_TASK_KEYS[number];

export interface CanonicalProfileCompletenessInput {
  fullName?: string | null;
  affiliation?: string | null;
  country?: string | null;
  affiliationCount: number;
  researchInterests?: readonly string[] | null;
  orcid?: string | null;
  googleScholar?: string | null;
  scopus?: string | null;
  hasPortrait: boolean;
  shortBio?: string | null;
  longBio?: string | null;
}

export interface ProfileCompletenessTask {
  key: ProfileCompletenessTaskKey;
  complete: boolean;
}

export interface ProfileCompletenessResult {
  tasks: ProfileCompletenessTask[];
  completedCount: number;
  totalCount: number;
  percent: number;
}

const present = (value: string | null | undefined) => Boolean(value?.trim());

export function calculateProfileCompleteness(
  profile: CanonicalProfileCompletenessInput,
): ProfileCompletenessResult {
  const tasks: ProfileCompletenessTask[] = [
    {
      key: "personalInformation",
      complete: present(profile.fullName) && present(profile.affiliation) && present(profile.country),
    },
    { key: "affiliations", complete: profile.affiliationCount > 0 },
    { key: "researchInterests", complete: Boolean(profile.researchInterests?.length) },
    {
      key: "researchIdentity",
      complete: present(profile.orcid) || present(profile.googleScholar) || present(profile.scopus),
    },
    { key: "portrait", complete: profile.hasPortrait },
    { key: "biography", complete: present(profile.shortBio) || present(profile.longBio) },
  ];
  const completedCount = tasks.filter(task => task.complete).length;
  const totalCount = tasks.length;

  return {
    tasks,
    completedCount,
    totalCount,
    percent: totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100),
  };
}
