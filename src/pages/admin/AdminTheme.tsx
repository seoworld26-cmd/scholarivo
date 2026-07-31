import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCircle2, Save, Palette } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useScholarData } from "@/context/ScholarDataContext";
import { cn } from "@/lib/utils";

const themes = [
  {
    id: "academic-classic",
    name: "Academic Classic",
    description: "Traditional academic aesthetic with clean lines and professional typography",
    preview: { primary: "oklch(0.28 0.09 255)", accent: "oklch(0.65 0.14 220)", bg: "oklch(0.99 0.002 240)" },
  },
  {
    id: "modern-research",
    name: "Modern Research",
    description: "Contemporary design with vibrant accents for dynamic researchers",
    preview: { primary: "oklch(0.45 0.18 255)", accent: "oklch(0.60 0.18 195)", bg: "oklch(0.98 0.01 240)" },
  },
  {
    id: "executive-scholar",
    name: "Executive Scholar",
    description: "Premium dark-navy theme projecting authority and expertise",
    preview: { primary: "oklch(0.18 0.08 260)", accent: "oklch(0.65 0.14 220)", bg: "oklch(0.97 0.005 250)" },
  },
];

const darkModeStyles = [
  {
    id: "dark-navy",
    name: "Dark Navy",
    description: "Premium navy cards with cyan accents. High contrast and professional.",
  },
  {
    id: "dark-glass",
    name: "Dark Glass",
    description: "Translucent cards with subtle blur. Modern and lightweight.",
  },
  {
    id: "dark-executive",
    name: "Dark Executive",
    description: "Deeper navy with gold accent. Premium scholar aesthetic.",
  },
];

const homepageSections = [
  "Profile Header",
  "Research Impact",
  "Recent Publications",
  "Active Projects",
  "Innovations",
  "Teaching",
  "Awards",
  "Gallery",
  "Contact",
];

export function AdminTheme() {
  const { toast } = useToast();
  const { appearanceSettings, setAppearanceSettings, featureSettings, setFeatureSettings } = useScholarData();
  const [activeTheme, setActiveTheme] = useState("academic-classic");
  const [darkModeStyle, setDarkModeStyle] = useState("dark-navy");

  const toggleSection = (section: string) => {
    const current = appearanceSettings.visibleSections || [];
    let updated: string[];
    if (current.includes(section)) {
      updated = current.filter((s) => s !== section);
    } else {
      updated = [...current, section];
    }
    setAppearanceSettings({
      ...appearanceSettings,
      visibleSections: updated,
    });
  };

  const updateSetting = (key: keyof typeof appearanceSettings, value: any) => {
    setAppearanceSettings({
      ...appearanceSettings,
      [key]: value,
    });
  };

  const handleSave = () => {
    // Apply classes for simulated preview dark/light settings if needed
    if (appearanceSettings.theme === "dark") {
      document.documentElement.classList.add("dark");
      document.documentElement.classList.remove("dark-glass", "dark-executive");
      if (darkModeStyle === "dark-glass") {
        document.documentElement.classList.add("dark-glass");
      } else if (darkModeStyle === "dark-executive") {
        document.documentElement.classList.add("dark-executive");
      }
    } else if (appearanceSettings.theme === "light") {
      document.documentElement.classList.remove("dark", "dark-glass", "dark-executive");
    }

    toast({ title: "Theme saved", description: "Your theme and visibility settings have been updated." });
  };

  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Theme & Visibility</h1>
          <p className="text-muted-foreground mt-0.5">Customize the look, feel, and structure of your public profile</p>
        </div>
        <Button onClick={handleSave} className="gap-2">
          <Save className="h-4 w-4" /> Save Settings
        </Button>
      </div>

      {/* Theme Cards */}
      <div>
        <h2 className="font-semibold mb-3 text-sm text-foreground">Select Theme Preset</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          {themes.map((theme) => (
            <div
              key={theme.id}
              className={cn(
                "rounded-xl border-2 p-4 cursor-pointer transition-all hover:border-primary bg-card",
                activeTheme === theme.id ? "border-primary shadow-md animate-scale-up" : "border-border"
              )}
              onClick={() => setActiveTheme(theme.id)}
            >
              {/* Preview swatch */}
              <div className="h-20 rounded-lg overflow-hidden mb-3 relative" style={{ background: theme.preview.bg }}>
                <div className="absolute left-0 top-0 bottom-0 w-10" style={{ background: theme.preview.primary }} />
                <div className="absolute top-3 left-14 right-3 h-2 rounded-full" style={{ background: theme.preview.primary, opacity: 0.3 }} />
                <div className="absolute top-7 left-14 right-6 h-1.5 rounded-full" style={{ background: theme.preview.accent, opacity: 0.4 }} />
                <div className="absolute bottom-3 left-14 flex gap-1">
                  <div className="w-6 h-6 rounded" style={{ background: theme.preview.primary }} />
                  <div className="w-6 h-6 rounded" style={{ background: theme.preview.accent }} />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-xs leading-none">{theme.name}</h3>
                  <p className="text-[10px] text-muted-foreground mt-1.5 leading-snug">{theme.description}</p>
                </div>
                {activeTheme === theme.id && <CheckCircle2 className="h-4 w-4 text-primary shrink-0 ml-1" />}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Design Controls */}
      <div className="glass-card rounded-xl p-6 space-y-5 border border-border/80">
        <h2 className="font-semibold text-sm">Design Controls</h2>
        <div className="grid sm:grid-cols-2 gap-5">
          <div className="space-y-2">
            <Label className="text-xs">Heading Size</Label>
            <Select value={appearanceSettings.headingSize || "Medium"} onValueChange={(v) => updateSetting("headingSize", v)}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["Small", "Medium", "Large"].map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Body Text Size</Label>
            <Select value={appearanceSettings.bodySize || "Medium"} onValueChange={(v) => updateSetting("bodySize", v)}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["Small", "Medium", "Large"].map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Font Style</Label>
            <Select value={appearanceSettings.fontStyle || "Modern"} onValueChange={(v) => updateSetting("fontStyle", v)}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["Modern", "Classic", "Elegant"].map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Section Spacing</Label>
            <Select value={appearanceSettings.spacing || "Comfortable"} onValueChange={(v) => updateSetting("spacing", v)}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["Compact", "Comfortable", "Spacious"].map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Primary Colour</Label>
            <Select value={appearanceSettings.primaryColor || "Blue"} onValueChange={(v) => updateSetting("primaryColor", v)}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["Blue", "Navy", "Indigo", "Purple", "Teal"].map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Accent Colour</Label>
            <Select value={appearanceSettings.accentColor || "Cyan"} onValueChange={(v) => updateSetting("accentColor", v)}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["Cyan", "Blue", "Green", "Amber", "Rose"].map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Theme Mode Settings */}
      <div className="glass-card rounded-xl p-6 space-y-5 border border-border/80">
        <h2 className="font-semibold flex items-center gap-2 text-sm">
          <Palette className="h-4 w-4 text-primary" />
          Theme Mode Settings
        </h2>

        <div className="flex items-center justify-between rounded-lg border p-4 bg-muted/20">
          <div>
            <Label className="font-medium text-xs">Theme Mode</Label>
            <p className="text-[10px] text-muted-foreground mt-0.5">Select light, dark, or system mode for your profile</p>
          </div>
          <Select value={appearanceSettings.theme || "light"} onValueChange={(v) => updateSetting("theme", v)}>
            <SelectTrigger className="w-[140px] h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="light">Light Mode</SelectItem>
              <SelectItem value="dark">Dark Mode</SelectItem>
              <SelectItem value="system">System Default</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {(appearanceSettings.theme === "dark" || appearanceSettings.theme === "system") && (
          <div className="space-y-3 pt-2">
            <Label className="text-xs">Dark Mode Palette Style</Label>
            <div className="grid sm:grid-cols-3 gap-3">
              {darkModeStyles.map((style) => (
                <div
                  key={style.id}
                  className={cn(
                    "rounded-lg border-2 p-3 cursor-pointer transition-all bg-card flex flex-col justify-between min-h-[90px]",
                    darkModeStyle === style.id ? "border-primary shadow-sm" : "border-border hover:border-primary/50"
                  )}
                  onClick={() => setDarkModeStyle(style.id)}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold">{style.name}</span>
                    {darkModeStyle === style.id && <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />}
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-normal">{style.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Feature Visibility */}
      <div className="glass-card rounded-xl p-6 space-y-4 border border-border/80">
        <div>
          <h2 className="font-semibold text-sm">Feature Visibility</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Toggle optional Scholarivo workspace features and profile expansions</p>
        </div>
        <div className="space-y-2 border rounded-lg overflow-hidden bg-card">
          <div className="flex items-center justify-between py-3 px-4 border-b border-border/60 hover:bg-muted/10 transition-colors">
            <div>
              <span className="text-xs font-medium text-foreground block">Enable Download Studio</span>
              <span className="text-[10px] text-muted-foreground">Allow generating academic CVs and scholar packs</span>
            </div>
            <Switch
              checked={featureSettings.downloadStudio}
              onCheckedChange={(checked) => setFeatureSettings({ ...featureSettings, downloadStudio: checked })}
            />
          </div>
          
          <div className="flex items-center justify-between py-3 px-4 border-b border-border/60 hover:bg-muted/10 transition-colors">
            <div>
              <span className="text-xs font-medium text-foreground block">Enable Blog Studio</span>
              <span className="text-[10px] text-muted-foreground">Write and manage academic insights articles</span>
            </div>
            <Switch
              checked={featureSettings.blogStudio}
              onCheckedChange={(checked) => setFeatureSettings({ ...featureSettings, blogStudio: checked })}
            />
          </div>

          <div className="flex items-center justify-between py-3 px-4 border-b border-border/60 hover:bg-muted/10 transition-colors">
            <div>
              <span className="text-xs font-medium text-foreground block">Show Blog on Public Profile</span>
              <span className="text-[10px] text-muted-foreground">Publish insights and show Blog link in public navbar</span>
            </div>
            <Switch
              checked={featureSettings.blogPublic}
              onCheckedChange={(checked) => setFeatureSettings({ ...featureSettings, blogPublic: checked })}
            />
          </div>

          <div className="flex items-center justify-between py-3 px-4 border-b border-border/60 hover:bg-muted/10 transition-colors">
            <div>
              <span className="text-xs font-medium text-foreground block">Allow Blog Sharing Buttons</span>
              <span className="text-[10px] text-muted-foreground">Enable quick share links to LinkedIn, Facebook, and X</span>
            </div>
            <Switch
              checked={featureSettings.allowBlogSharing}
              onCheckedChange={(checked) => setFeatureSettings({ ...featureSettings, allowBlogSharing: checked })}
            />
          </div>

          <div className="flex items-center justify-between py-3 px-4 hover:bg-muted/10 transition-colors">
            <div>
              <span className="text-xs font-medium text-foreground block">Allow Scholarivo Network Tagging in Blog</span>
              <span className="text-[10px] text-muted-foreground">Tag connected scholars from the central Scholarivo store</span>
            </div>
            <Switch
              checked={featureSettings.allowNetworkTagging}
              onCheckedChange={(checked) => setFeatureSettings({ ...featureSettings, allowNetworkTagging: checked })}
            />
          </div>
        </div>
      </div>

      {/* Homepage sections */}
      <div className="glass-card rounded-xl p-6 space-y-4 border border-border/80">
        <div>
          <h2 className="font-semibold text-sm">Homepage Visibility Sections</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Toggle which sections are rendered on your public site page</p>
        </div>
        <div className="space-y-2 border rounded-lg overflow-hidden bg-card">
          {homepageSections.map((section) => {
            const isVisible = (appearanceSettings.visibleSections || []).includes(section);
            return (
              <div key={section} className="flex items-center justify-between py-3 px-4 border-b border-border/60 last:border-0 hover:bg-muted/10 transition-colors">
                <span className="text-xs font-medium text-foreground">{section}</span>
                <Switch checked={isVisible} onCheckedChange={() => toggleSection(section)} />
              </div>
            );
          })}
        </div>
        <p className="text-[10px] text-muted-foreground italic">Homepage section drag-to-reorder configuration is coming in a future update.</p>
      </div>
    </div>
  );
}
