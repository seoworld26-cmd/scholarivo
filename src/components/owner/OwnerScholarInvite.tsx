import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectionCard } from "@/components/layout/PagePrimitives";
import { isValidEmail } from "@/lib/authentication";
import { inviteScholar } from "@/lib/scholarInvitationRepository";

export function OwnerScholarInvite() {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string }>();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!displayName.trim() || !isValidEmail(email)) {
      setNotice({ tone: "error", message: "Enter the scholar's name and a valid email address." });
      return;
    }
    setBusy(true);
    setNotice(undefined);
    try {
      const result = await inviteScholar(email, displayName);
      setDisplayName("");
      setEmail("");
      setNotice({
        tone: "success",
        message: `Invitation sent. It expires ${new Date(result.expiresAt).toLocaleString()}.`,
      });
    } catch (error) {
      setNotice({ tone: "error", message: error instanceof Error ? error.message : "The invitation could not be sent." });
    } finally {
      setBusy(false);
    }
  };

  return <SectionCard>
    <h2 className="font-semibold">Invite a scholar</h2>
    <p className="mt-1 text-sm text-muted-foreground">The secure email link opens Scholarivo's dedicated invitation acceptance page.</p>
    <form className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end" onSubmit={submit} noValidate>
      <div className="space-y-2"><Label htmlFor="invite-scholar-name">Full name</Label><Input id="invite-scholar-name" value={displayName} onChange={event => setDisplayName(event.target.value)} autoComplete="name" maxLength={120} required /></div>
      <div className="space-y-2"><Label htmlFor="invite-scholar-email">Email</Label><Input id="invite-scholar-email" type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required /></div>
      <Button disabled={busy}>{busy ? "Sending…" : "Send invitation"}</Button>
    </form>
    {notice && <p className={`mt-4 rounded-lg p-3 text-sm ${notice.tone === "error" ? "bg-destructive/10 text-destructive" : "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"}`} role={notice.tone === "error" ? "alert" : "status"} aria-live="polite">{notice.message}</p>}
  </SectionCard>;
}
