import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Save, AlertCircle, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useScholarData } from "@/context/ScholarDataContext";

export function AdminSettings() {
  const { toast } = useToast();
  const { scholarProfile, setScholarProfile, accountSettings, setAccountSettings, resetData } = useScholarData();
  const [notifications, setNotifications] = useState({
    email: true,
    collabRequests: true,
    weeklyDigest: false,
  });

  const [passwordForm, setPasswordForm] = useState({
    current: "",
    new: "",
    confirm: ""
  });

  const handleSaveAccount = () => {
    toast({ title: "Account updated", description: "Your display details have been updated." });
  };

  const handleUpdatePassword = () => {
    if (passwordForm.new !== passwordForm.confirm) {
      toast({ title: "Error", description: "Passwords do not match", variant: "destructive" });
      return;
    }
    toast({ title: "Password updated", description: "Your login password has been changed." });
    setPasswordForm({ current: "", new: "", confirm: "" });
  };

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Account Settings</h1>
        <p className="text-muted-foreground mt-0.5">Manage your account preferences and security options</p>
      </div>

      {/* Account Info */}
      <div className="glass-card rounded-xl p-6 space-y-5 border border-border/80">
        <h2 className="font-semibold text-sm">Account Information</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-xs">Display Name</Label>
            <Input 
              value={accountSettings.displayName || ""} 
              onChange={(e) => {
                setAccountSettings({ ...accountSettings, displayName: e.target.value });
                setScholarProfile({ ...scholarProfile, name: e.target.value });
              }} 
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Login Email</Label>
            <Input 
              type="email" 
              value={accountSettings.loginEmail || ""} 
              onChange={(e) => {
                setAccountSettings({ ...accountSettings, loginEmail: e.target.value });
                setScholarProfile({ ...scholarProfile, email: e.target.value });
              }} 
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              Note: Public Contact Email is managed in Profile & Bio.
            </p>
          </div>
        </div>
        <Button onClick={handleSaveAccount} className="gap-2 h-9 text-xs font-semibold">
          <Save className="h-4 w-4" /> Save Account Info
        </Button>
      </div>

      {/* Password update */}
      <div className="glass-card rounded-xl p-6 space-y-4 border border-border/80">
        <h2 className="font-semibold text-sm">Change Password</h2>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label className="text-xs">Current Password</Label>
            <Input 
              type="password" 
              placeholder="••••••••" 
              value={passwordForm.current}
              onChange={(e) => setPasswordForm({ ...passwordForm, current: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs">New Password</Label>
            <Input 
              type="password" 
              placeholder="••••••••" 
              value={passwordForm.new}
              onChange={(e) => setPasswordForm({ ...passwordForm, new: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Confirm New Password</Label>
            <Input 
              type="password" 
              placeholder="••••••••" 
              value={passwordForm.confirm}
              onChange={(e) => setPasswordForm({ ...passwordForm, confirm: e.target.value })}
            />
          </div>
        </div>
        <Button variant="outline" className="h-9 text-xs font-semibold" onClick={handleUpdatePassword}>
          Update Password
        </Button>
      </div>

      {/* Notifications */}
      <div className="glass-card rounded-xl p-6 space-y-4 border border-border/80">
        <h2 className="font-semibold text-sm">Notification Preferences</h2>
        {[
          { key: "email", label: "Email Notifications", description: "Receive email for important updates" },
          { key: "collabRequests", label: "Collaboration Request Alerts", description: "Get notified when someone sends a collaboration request" },
          { key: "weeklyDigest", label: "Weekly Research Digest", description: "Weekly summary of your profile views and activity" },
        ].map((pref) => (
          <div key={pref.key} className="flex items-center justify-between py-2 border-b border-border/40 last:border-none">
            <div>
              <p className="text-xs font-semibold">{pref.label}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{pref.description}</p>
            </div>
            <Switch
              checked={notifications[pref.key as keyof typeof notifications]}
              onCheckedChange={(v) => setNotifications({ ...notifications, [pref.key]: v })}
            />
          </div>
        ))}
      </div>

      {/* Developer Options & Reset */}
      <div className="glass-card rounded-xl p-6 space-y-4 border-amber-200 border bg-amber-50/10">
        <h2 className="font-semibold text-amber-700 text-sm">Reset Options</h2>
        <Separator />
        <div className="flex items-start gap-3">
          <RefreshCw className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="text-xs font-semibold">Reset Demo Data</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Wipe all your custom changes (including added, edited, or deleted publications, projects, innovations, experience, awards, and snapshots) and reload the default MSU demo arrays.</p>
          </div>
          <Button 
            variant="outline" 
            size="sm" 
            className="h-8 text-xs text-amber-700 border-amber-300 bg-white hover:bg-amber-50"
            onClick={() => {
              if (window.confirm("Are you sure you want to reset all your changes to default demo data? This will clear custom localStorage records and refresh the page.")) {
                resetData();
              }
            }}
          >
            Reset Demo Data
          </Button>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="glass-card rounded-xl p-6 space-y-4 border-destructive/30 border">
        <h2 className="font-semibold text-destructive text-sm">Danger Zone</h2>
        <Separator />
        <div className="flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="text-xs font-semibold">Delete Account</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Permanently delete your Scholarivo account and all data. This cannot be undone.</p>
          </div>
          <Button variant="destructive" size="sm" className="h-8 text-xs" disabled>Delete Account</Button>
        </div>
      </div>
    </div>
  );
}
