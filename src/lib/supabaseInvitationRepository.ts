import { requireSupabaseClient } from "@/lib/supabaseClient";

export type InvitationAcceptanceStatus =
  | "pending"
  | "accepted"
  | "authentication_required"
  | "invitation_required"
  | "invitation_expired"
  | "invitation_reused"
  | "invitation_revoked"
  | "invitation_mismatch"
  | "profile_required";

function statusFrom(value: unknown): InvitationAcceptanceStatus {
  const status = String((value as { status?: unknown } | null)?.status || "invitation_required");
  return [
    "pending", "accepted", "authentication_required", "invitation_required",
    "invitation_expired", "invitation_reused", "invitation_revoked",
    "invitation_mismatch", "profile_required",
  ].includes(status) ? status as InvitationAcceptanceStatus : "invitation_required";
}

export async function getOwnInvitationAcceptance(): Promise<InvitationAcceptanceStatus> {
  const { data, error } = await requireSupabaseClient().rpc("get_own_invitation_acceptance");
  if (error) throw new Error("Scholarivo could not validate this invitation.");
  return statusFrom(data);
}

export async function acceptOwnInvitation(): Promise<InvitationAcceptanceStatus> {
  const { data, error } = await requireSupabaseClient().rpc("accept_own_invitation");
  if (error) throw new Error("Scholarivo could not complete this invitation.");
  return statusFrom(data);
}
