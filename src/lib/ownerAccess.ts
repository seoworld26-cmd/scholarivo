export function hasDatasetOwnerAccess(profile: unknown): boolean {
  const candidate = profile as any;
  const roles = [candidate?.role, candidate?.currentUser?.role];
  return roles.includes("superadmin") ||
    roles.includes("platform_owner") ||
    roles.includes("platform_admin");
}
