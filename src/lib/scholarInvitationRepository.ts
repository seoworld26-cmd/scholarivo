import { getSupabaseClient } from "@/lib/supabaseClient";

export interface ScholarInvitationResult {
  invited: true;
  expiresAt: string;
}

export async function inviteScholar(email: string, displayName: string): Promise<ScholarInvitationResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error("Scholar invitations require configured Supabase authentication.");
  const { data, error } = await client.functions.invoke("invite-scholar", {
    body: { email: email.trim(), displayName: displayName.trim() },
  });
  if (error || !data?.invited) {
    if (data?.error === "owner_authorization_required") throw new Error("Verified platform-owner authorization is required.");
    throw new Error("The invitation could not be sent. Check the address or try again later.");
  }
  return { invited: true, expiresAt: String(data.expiresAt || "") };
}
