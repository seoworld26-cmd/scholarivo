import { useRef, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useScholarData } from "@/context/ScholarDataContext";
import { useAuthentication } from "@/context/CurrentUserContext";
import { getCanonicalScholarPath } from "@/lib/publicRoutes";
import { useProfileMedia } from "@/hooks/useProfileMedia";
import { getProfileCompletenessState, getScholarInitials } from "@/lib/scholarIdentity";
import { calculateProfileCompleteness } from "@/lib/profileCompleteness";
import { saveAuthoritativeScholarProfile } from "@/lib/supabaseScholarSettingsRepository";
import { CvUploadPanel } from "@/components/CvUploadPanel";
import { toast } from "sonner";
import { validateGoogleScholarProfileUrl } from "@/lib/onboarding";
import { saveOwnGoogleScholarIdentity } from "@/lib/scholarSyncRepository";
import { repositoryMode } from "@/lib/supabaseClient";
import { 
  MapPin, 
  Briefcase, 
  Plus, 
  Edit, 
  Trash2, 
  Copy, 
  ExternalLink, 
  Check, 
  X,
  FileText,
  Download,
  CheckCircle2,
  Sparkles
} from "lucide-react";
import { Link } from "react-router-dom";
import "./adminProfile.css";

// Supported link platforms for Contact & Links
const LINK_PLATFORMS = [
  { key: "googleScholar", label: "Google Scholar", placeholder: "https://scholar.google.com/citations?user=..." },
  { key: "scopus", label: "Scopus", placeholder: "https://scopus.com/authid/detail.uri?authorId=..." },
  { key: "orcid", label: "ORCID", placeholder: "https://orcid.org/0000-0000-..." },
  { key: "wos", label: "Web of Science", placeholder: "https://www.webofscience.com/wos/..." },
  { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/in/..." },
  { key: "researchGate", label: "ResearchGate", placeholder: "https://researchgate.net/profile/..." },
  { key: "personalWebsite", label: "Personal Website", placeholder: "https://yourwebsite.com" },
  { key: "email", label: "Email Address", placeholder: "your.email@university.edu" },
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/..." },
  { key: "whatsapp", label: "WhatsApp Number", placeholder: "+60 12-345 6789" },
  { key: "xProfile", label: "X / Twitter", placeholder: "https://x.com/username" },
];

export function AdminProfile() {
  const { 
    scholarProfile, 
    setScholarProfile, 
    experience, 
    setExperience, 
    publications, 
    projects,
    researchMetrics,
    publicIdentity,
    setPublicIdentity,
  } = useScholarData();
  const authentication = useAuthentication();

  const { photoDataUrl, uploadPhoto, removePhoto } = useProfileMedia();
  const photoInputRef = useRef<HTMLInputElement>(null);

  // States (G. Default to empty array, no mock London Business School demo data)
  const [education, setEducation] = useState<any[]>(() => {
    if (authentication.mode === "supabase") return [];
    try {
      const raw = localStorage.getItem("education_list");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Local state copy for forms
  const [profileForm, setProfileForm] = useState({ ...scholarProfile });
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);

  // Modal handlers
  const [isAffiliationOpen, setIsAffiliationOpen] = useState(false);
  const [editingAffIndex, setEditingAffIndex] = useState<number | null>(null);
  const [affForm, setAffForm] = useState({
    company: "",
    role: "",
    department: "",
    location: "",
    start: "",
    end: "",
    currentlyWorking: false,
    showOnHeader: false,
    primary: false
  });

  const [isEducationOpen, setIsEducationOpen] = useState(false);
  const [editingEduIndex, setEditingEduIndex] = useState<number | null>(null);
  const [eduForm, setEduForm] = useState({
    degree: "",
    institution: "",
    start: "",
    end: "",
    field: ""
  });

  const [isInterestOpen, setIsInterestOpen] = useState(false);
  const [interestInput, setInterestInput] = useState("");

  const [isLinkOpen, setIsLinkOpen] = useState(false);
  const [linkForm, setLinkForm] = useState({
    platform: "linkedin",
    value: ""
  });

  const [isQuickViewOpen, setIsQuickViewOpen] = useState(false);

  // Save education list changes
  useEffect(() => {
    if (authentication.mode === "local-development") {
      localStorage.setItem("education_list", JSON.stringify(education));
    }
  }, [authentication.mode, education]);

  // Keep profile local state in sync
  useEffect(() => {
    setProfileForm({ ...scholarProfile });
  }, [scholarProfile]);

  // Title prefix deduplication formatter (A)
  const formatDisplayName = (prefixVal?: string, fullNameVal?: string, nameVal?: string) => {
    const nameToUse = (fullNameVal || nameVal || "").trim();
    const prefix = (prefixVal || "").trim();
    if (!prefix) return nameToUse;

    const lowerName = nameToUse.toLowerCase();
    const lowerPrefix = prefix.toLowerCase();

    // Prevent duplicate prefix
    if (lowerName.startsWith(lowerPrefix)) {
      return nameToUse;
    }

    const commonTitles = ["dr.", "dr", "prof.", "prof", "professor", "associate prof.", "assoc. prof.", "assoc. prof", "mrs.", "mr.", "ms."];
    const hasTitleAlready = commonTitles.some(title => lowerName.startsWith(title));
    if (hasTitleAlready) {
      return nameToUse;
    }

    return `${prefix} ${nameToUse}`;
  };

  // Header display line resolver (B)
  const getAffiliationLine = () => {
    const headerAff = experience.find((e) => e.showOnHeader);
    
    if (headerAff) {
      const designation = (headerAff.role || scholarProfile.designation || "").trim();
      const institution = (headerAff.company || "").trim();
      const location = (headerAff.location || scholarProfile.country || "").trim();
      
      if (designation && institution) {
        return `${designation} at ${institution}${location ? `, ${location}` : ""}`;
      } else if (institution) {
        return `Affiliated with ${institution}${location ? `, ${location}` : ""}`;
      } else if (designation) {
        return `${designation}${location ? ` · ${location}` : ""}`;
      }
    }
    
    // Fallback to profile properties
    const designation = (scholarProfile.designation || "").trim();
    const institution = (scholarProfile.affiliation || "").trim();
    const location = (scholarProfile.country || "").trim();
    
    if (designation && institution) {
      return `${designation} at ${institution}${location ? `, ${location}` : ""}`;
    } else if (institution) {
      return `Affiliated with ${institution}${location ? `, ${location}` : ""}`;
    } else if (designation) {
      return `${designation}${location ? ` · ${location}` : ""}`;
    }
    
    return "Affiliation not added yet.";
  };

  // Six equally weighted tasks derived from canonical profile records only.
  const completeness = calculateProfileCompleteness({
    fullName: scholarProfile.fullName || scholarProfile.name,
    affiliation: scholarProfile.affiliation,
    country: scholarProfile.country,
    affiliationCount: experience.length,
    researchInterests: scholarProfile.researchAreas,
    orcid: scholarProfile.orcid,
    googleScholar: scholarProfile.googleScholar,
    scopus: scholarProfile.scopus,
    hasPortrait: Boolean(photoDataUrl),
    shortBio: scholarProfile.shortBio,
    longBio: scholarProfile.longBio,
  });
  const taskComplete = (key: (typeof completeness.tasks)[number]["key"]) =>
    completeness.tasks.find(task => task.key === key)?.complete ?? false;
  const { completedCount, totalCount, percent: completenessPercent } = completeness;
  const hasPersonalInfo = taskComplete("personalInformation");
  const hasAffiliations = taskComplete("affiliations");
  const hasInterests = taskComplete("researchInterests");
  const hasResearchIdentity = taskComplete("researchIdentity");
  const hasPhoto = taskComplete("portrait");
  const hasBio = taskComplete("biography");
  const completenessState = getProfileCompletenessState(completenessPercent);

  // Exporters
  const handleExportPublications = () => {
    if (!publications || publications.length === 0) {
      toast.error("No publications available to export.");
      return;
    }

    const htmlString = `
      <html>
        <head>
          <meta charset="utf-8">
          <title>Publications List</title>
          <style>
            body { font-family: 'Calibri', 'Arial', sans-serif; line-height: 1.5; margin: 1in; color: #0f172a; }
            h1 { color: #06224a; font-size: 20pt; border-bottom: 2px solid #06224a; padding-bottom: 6px; margin-bottom: 20px; }
            .meta-info { margin-bottom: 30px; font-size: 11pt; color: #475569; }
            .pub-item { margin-bottom: 14px; font-size: 11pt; text-align: justify; }
          </style>
        </head>
        <body>
          <h1>Publications Export</h1>
          <div class="meta-info">
            <p><strong>Scholar Name:</strong> ${scholarProfile.fullName || scholarProfile.name || "N/A"}</p>
            <p><strong>Export Date:</strong> ${new Date().toLocaleDateString()}</p>
            <p><strong>Total Publications:</strong> ${publications.length}</p>
          </div>
          <ol>
            ${publications.map((pub) => {
              const doiStr = pub.doi ? ` DOI: ${pub.doi}` : "";
              const journalStr = pub.journal || pub.source || "";
              return `
                <li class="pub-item">
                  ${pub.authors || "Unknown Authors"} (${pub.year || "n.d."}). 
                  "${pub.title}." 
                  <u>${journalStr}</u>.${doiStr}
                </li>
              `;
            }).join("")}
          </ol>
        </body>
      </html>
    `;

    const blob = new Blob([htmlString], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "scholarivo-publications-export.doc";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Publications list exported successfully.");
  };

  // Profile save handlers
  const handleSaveProfile = async () => {
    const displayName = String(profileForm.fullName || profileForm.name || "").replace(/\s+/g, " ").trim();
    if (!displayName) {
      toast.error("Enter your full scholar name.");
      return;
    }
    const nextProfile = { ...profileForm, name: displayName, fullName: displayName };
    try {
      if (authentication.mode === "supabase" && authentication.scholarId) {
        await saveAuthoritativeScholarProfile(authentication.scholarId, nextProfile);
        await authentication.refreshIdentity();
      }
      setScholarProfile(nextProfile);
      setPublicIdentity(previous => ({
        ...previous,
        visibility: { ...previous.visibility, profileResearchInterests: nextProfile.researchAreas },
      }));
      setIsEditProfileOpen(false);
      toast.success("Profile details updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Profile details could not be saved.");
    }
  };

  const [variantInput, setVariantInput] = useState("");
  const [editingVariantIndex, setEditingVariantIndex] = useState<number | null>(null);

  const handleAddVariant = () => {
    if (!variantInput.trim()) return;

    // Normalise spaces and punctuation
    const cleaned = variantInput.trim().replace(/\s+/g, " ");

    const currentVariants = scholarProfile.publicationNameVariants || [];
    if (currentVariants.includes(cleaned)) {
      toast.error("This name variation already exists.");
      return;
    }

    let updatedVariants = [...currentVariants];
    if (editingVariantIndex !== null) {
      updatedVariants[editingVariantIndex] = cleaned;
      setEditingVariantIndex(null);
      toast.success("Name variation updated.");
    } else {
      updatedVariants.push(cleaned);
      toast.success("Name variation added.");
    }

    setScholarProfile({
      ...scholarProfile,
      publicationNameVariants: updatedVariants
    });
    setVariantInput("");
  };

  const handleEditVariant = (idx: number) => {
    const currentVariants = scholarProfile.publicationNameVariants || [];
    setVariantInput(currentVariants[idx]);
    setEditingVariantIndex(idx);
  };

  const handleRemoveVariant = (idx: number) => {
    const currentVariants = scholarProfile.publicationNameVariants || [];
    const updated = currentVariants.filter((_, i) => i !== idx);
    setScholarProfile({
      ...scholarProfile,
      publicationNameVariants: updated
    });
    toast.success("Name variation removed.");
  };

  // Photo handlers
  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadPhoto(file);
      toast.success("Photo updated successfully.");
    } catch {
      toast.error("Failed to upload photo.");
    }
    e.target.value = "";
  };

  // Affiliations CRUD
  const openAddAff = () => {
    setEditingAffIndex(null);
    setAffForm({
      company: "",
      role: "",
      department: "",
      location: "",
      start: "",
      end: "",
      currentlyWorking: false,
      showOnHeader: false,
      primary: false
    });
    setIsAffiliationOpen(true);
  };

  const openEditAff = (idx: number) => {
    const target = experience[idx];
    setEditingAffIndex(idx);
    setAffForm({
      company: target.company || "",
      role: target.role || "",
      department: target.department || "",
      location: target.location || "",
      start: target.start || "",
      end: target.end || "",
      currentlyWorking: target.currentlyWorking || target.end === "Present" || false,
      showOnHeader: target.showOnHeader || false,
      primary: target.primary || false
    });
    setIsAffiliationOpen(true);
  };

  const handleSaveAffiliation = () => {
    if (!affForm.company.trim() || !affForm.role.trim()) {
      toast.error("Institution name and role/title are required.");
      return;
    }

    let updatedExps = [...experience];
    const item = {
      ...affForm,
      end: affForm.currentlyWorking ? "Present" : affForm.end,
      id: editingAffIndex !== null ? experience[editingAffIndex].id : `aff-${Date.now()}`
    };

    // If marked Show on Profile Header, remove showOnHeader from others
    if (item.showOnHeader) {
      updatedExps = updatedExps.map((e) => ({ ...e, showOnHeader: false }));
    }

    // Keep primary status aligned
    if (item.primary) {
      updatedExps = updatedExps.map((e) => ({ ...e, primary: false }));
    }

    if (editingAffIndex !== null) {
      updatedExps[editingAffIndex] = item;
    } else {
      updatedExps.push(item);
    }

    setExperience(updatedExps);
    setIsAffiliationOpen(false);
    toast.success(editingAffIndex !== null ? "Affiliation updated." : "Affiliation added.");
  };

  const handleDeleteAffiliation = (idx: number) => {
    if (confirm("Are you sure you want to delete this affiliation?")) {
      const updated = experience.filter((_, i) => i !== idx);
      setExperience(updated);
      toast.success("Affiliation removed.");
    }
  };

  // E. Import profile details as first affiliation
  const handleImportProfileAffiliation = () => {
    const company = (scholarProfile.affiliation || "").trim();
    const role = (scholarProfile.designation || "").trim();
    const location = (scholarProfile.country || "").trim();
    if (!company && !role && !location) {
      toast.error("Add your own affiliation details before importing them.");
      return;
    }
    const newAff = {
      id: `aff-${Date.now()}`,
      company,
      role,
      department: "",
      location,
      start: new Date().getFullYear().toString(),
      end: "Present",
      currentlyWorking: true,
      showOnHeader: true,
      primary: true
    };
    setExperience([newAff]);
    toast.success("Affiliation created from current profile details.");
  };

  // F. Autofill form with current profile info inside modal
  const handleAutofillCurrentProfile = () => {
    setAffForm({
      ...affForm,
      company: (scholarProfile.affiliation || "").trim(),
      role: (scholarProfile.designation || "").trim(),
      location: (scholarProfile.country || "").trim(),
      currentlyWorking: true,
      showOnHeader: true,
      end: "Present"
    });
    toast.info("Form filled with current profile details.");
  };

  // Education CRUD
  const openAddEdu = () => {
    setEditingEduIndex(null);
    setEduForm({
      degree: "",
      institution: "",
      start: "",
      end: "",
      field: ""
    });
    setIsEducationOpen(true);
  };

  const openEditEdu = (idx: number) => {
    const target = education[idx];
    setEditingEduIndex(idx);
    setEduForm({
      degree: target.degree || "",
      institution: target.institution || "",
      start: target.start || "",
      end: target.end || "",
      field: target.field || ""
    });
    setIsEducationOpen(true);
  };

  const handleSaveEducation = () => {
    if (!eduForm.degree.trim() || !eduForm.institution.trim()) {
      toast.error("Degree and Institution name are required.");
      return;
    }

    const updated = [...education];
    const item = {
      ...eduForm,
      id: editingEduIndex !== null ? education[editingEduIndex].id : `edu-${Date.now()}`
    };

    if (editingEduIndex !== null) {
      updated[editingEduIndex] = item;
    } else {
      updated.push(item);
    }

    setEducation(updated);
    setIsEducationOpen(false);
    toast.success(editingEduIndex !== null ? "Education entry updated." : "Education entry added.");
  };

  const handleDeleteEducation = (idx: number) => {
    if (confirm("Are you sure you want to delete this education entry?")) {
      const updated = education.filter((_, i) => i !== idx);
      setEducation(updated);
      toast.success("Education entry removed.");
    }
  };

  // Research Interests CRUD
  const handleAddInterest = async () => {
    const val = interestInput.trim();
    if (!val) return;
    if (scholarProfile.researchAreas.includes(val)) {
      toast.error("This interest area already exists.");
      return;
    }
    const updated = [...scholarProfile.researchAreas, val];
    const nextProfile = { ...scholarProfile, researchAreas: updated };
    try {
      if (authentication.mode === "supabase" && authentication.scholarId) {
        await saveAuthoritativeScholarProfile(authentication.scholarId, nextProfile);
      }
      setScholarProfile(nextProfile);
      setPublicIdentity(previous => ({
        ...previous,
        visibility: { ...previous.visibility, profileResearchInterests: updated },
      }));
      setInterestInput("");
      setIsInterestOpen(false);
      toast.success("Research interest added.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Research interest could not be saved.");
    }
  };

  const handleDeleteInterest = async (area: string) => {
    const updated = scholarProfile.researchAreas.filter((a) => a !== area);
    const nextProfile = { ...scholarProfile, researchAreas: updated };
    try {
      if (authentication.mode === "supabase" && authentication.scholarId) {
        await saveAuthoritativeScholarProfile(authentication.scholarId, nextProfile);
      }
      setScholarProfile(nextProfile);
      setPublicIdentity(previous => ({
        ...previous,
        visibility: { ...previous.visibility, profileResearchInterests: updated },
      }));
      toast.success("Research interest removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Research interest could not be removed.");
    }
  };

  // Links CRUD
  const openAddLink = (platformKey: string) => {
    setLinkForm({
      platform: platformKey,
      value: (scholarProfile as any)[platformKey] || ""
    });
    setIsLinkOpen(true);
  };

  const handleSaveLink = async () => {
    let value = linkForm.value.trim();
    try {
      if (linkForm.platform === "googleScholar") {
        const validation = validateGoogleScholarProfileUrl(value);
        if (!validation.valid) { toast.error(validation.message); return; }
        value = validation.identity.normalizedUrl;
        if (repositoryMode === "supabase") await saveOwnGoogleScholarIdentity(validation.identity);
      }
      setScholarProfile({ ...scholarProfile, [linkForm.platform]: value });
      setIsLinkOpen(false);
      toast.success("Platform link saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Platform link could not be saved.");
    }
  };

  const handleDeleteLink = (platformKey: string) => {
    if (confirm("Are you sure you want to clear this link?")) {
      setScholarProfile({
        ...scholarProfile,
        [platformKey]: ""
      });
      toast.success("Link cleared.");
    }
  };

  const handleCopyLink = (val: string) => {
    navigator.clipboard.writeText(val);
    toast.success("Copied to clipboard");
  };

  // Selected Header values for Popup Quick View
  const selectedHeaderAff = experience.find((e) => e.showOnHeader);
  const popupDisplayName = formatDisplayName(scholarProfile.titlePrefix, scholarProfile.fullName, scholarProfile.name);
  const popupDesignation = selectedHeaderAff ? selectedHeaderAff.role : (scholarProfile.designation || "N/A");
  const popupInstitution = selectedHeaderAff ? selectedHeaderAff.company : (scholarProfile.affiliation || "N/A");
  const popupLocation = selectedHeaderAff ? selectedHeaderAff.location : (scholarProfile.country || "N/A");

  return (
    <div className="scholarivo-profile-page px-4 py-5 sm:p-6 max-w-7xl mx-auto space-y-6">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Profile & Bio</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Redesign your professional academic footprint</p>
        </div>
      </div>

      <CvUploadPanel />

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-left">
        
        {/* Left main columns */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Main Profile Card */}
          <div className="glass-card rounded-xl p-6 border border-border bg-white shadow-sm flex flex-col md:flex-row gap-6 items-start">
            {/* Avatar block */}
            <div className="flex flex-col items-center gap-3 shrink-0">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoSelect}
              />
              <div className="w-28 h-28 rounded-full border-2 border-slate-200/80 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 shadow-sm relative group">
                {photoDataUrl ? (
                  <img src={photoDataUrl} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-3xl font-black text-slate-400">{getScholarInitials(scholarProfile.fullName || scholarProfile.name)}</span>
                )}
              </div>
              <div className="flex gap-1">
                <Button 
                  size="sm" 
                  variant="outline" 
                  onClick={() => photoInputRef.current?.click()}
                  className="h-7 text-xs px-2"
                >
                  Change
                </Button>
                {photoDataUrl && (
                  <Button 
                    size="sm" 
                    variant="ghost" 
                    onClick={removePhoto}
                    className="h-7 w-7 p-0 text-destructive hover:text-destructive hover:bg-red-50"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>

            {/* Info details */}
            <div className="flex-1 space-y-3 min-w-0">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold text-slate-800 leading-tight">
                    {formatDisplayName(scholarProfile.titlePrefix, scholarProfile.fullName, scholarProfile.name)}
                  </h2>
                  <span className="inline-flex items-center gap-1 bg-blue-50 text-[#1d5fd8] text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border border-blue-100">
                    <CheckCircle2 className="h-3 w-3 fill-current text-[#1d5fd8]" /> Verified
                  </span>
                </div>
                
                {/* Header affiliation line text (B) */}
                <p className="text-sm font-semibold text-slate-600 flex items-center gap-1.5 flex-wrap">
                  <Briefcase className="h-4 w-4 text-[#2563eb]" /> {getAffiliationLine()}
                </p>
                
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  {scholarProfile.country || "Location not added."}
                </p>
              </div>

              {scholarProfile.shortBio && (
                <p className="text-sm text-slate-600 italic border-l-2 border-slate-200 pl-3 leading-relaxed line-clamp-3">
                  "{scholarProfile.shortBio}"
                </p>
              )}

              {scholarProfile.researchAreas.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {scholarProfile.researchAreas.map((area) => (
                    <Badge key={area} variant="secondary" className="text-xs px-2 py-0.5 bg-slate-100 text-slate-700 hover:bg-slate-200/80">
                      {area}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic pt-1">No research areas configured.</p>
              )}

              <div className="pt-2">
                <Button 
                  size="sm" 
                  variant="outline" 
                  onClick={() => setIsEditProfileOpen(true)}
                  className="h-8 gap-1.5 text-xs text-[#06224a] hover:bg-slate-50 border-slate-200"
                >
                  <Edit className="h-3.5 w-3.5" /> Edit Profile Details
                </Button>
              </div>
            </div>
          </div>

          {/* Publication Name Variations Section */}
          <div className="glass-card rounded-xl p-6 border border-border bg-white shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-slate-800 text-base">Publication Name Variations</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Add the name formats that may appear in your academic publications.
              </p>
              <p className="text-[11px] text-slate-400 italic mt-1 leading-normal">
                Add the name forms you use in publications. Scholarivo uses these variations to verify that imported or manually added publications belong to you.
              </p>
            </div>

            <div className="profile-action-row flex gap-2">
              <Input 
                placeholder="e.g. Emily Carter" 
                value={variantInput} 
                onChange={(e) => setVariantInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddVariant()}
                className="text-xs"
              />
              <Button 
                onClick={handleAddVariant} 
                className="bg-[#2563eb] text-white hover:bg-blue-600 border-none font-bold text-xs"
              >
                {editingVariantIndex !== null ? "Save" : "Add"}
              </Button>
              {editingVariantIndex !== null && (
                <Button 
                  variant="ghost" 
                  onClick={() => {
                    setEditingVariantIndex(null);
                    setVariantInput("");
                  }}
                  className="text-xs text-slate-500"
                >
                  Cancel
                </Button>
              )}
            </div>

            {/* List of current variations */}
            {(!scholarProfile.publicationNameVariants || scholarProfile.publicationNameVariants.length === 0) ? (
              <p className="text-xs text-slate-400 italic">No name variations added yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2 pt-1">
                {scholarProfile.publicationNameVariants.map((variant, idx) => (
                  <div 
                    key={idx} 
                    className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 border rounded-full px-3 py-1 text-xs text-slate-700 transition-colors"
                  >
                    <span>{variant}</span>
                    <button 
                      onClick={() => handleEditVariant(idx)}
                      className="text-slate-400 hover:text-slate-600 transition-colors"
                      title="Edit variation"
                    >
                      <Edit className="h-3 w-3" />
                    </button>
                    <button 
                      onClick={() => handleRemoveVariant(idx)}
                      className="text-red-400 hover:text-red-600 transition-colors"
                      title="Remove variation"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-slate-50 border border-dashed rounded-lg p-3 text-[11px] text-slate-500 leading-normal space-y-1">
              <p className="font-semibold text-slate-600">Examples of equivalent variations:</p>
              <ul className="list-disc pl-4 space-y-0.5">
                <li>Emily Carter</li>
                <li>Carter, E.</li>
                <li>E. Carter</li>
                <li>Carter, Emily</li>
              </ul>
            </div>
          </div>

          {/* Affiliations Section */}
          <div className="glass-card rounded-xl p-6 border border-border bg-white shadow-sm space-y-4">
            <div className="profile-inline-entry flex items-center justify-between gap-3 border-b pb-2">
              <h3 className="font-bold text-slate-800 text-base">Professional Affiliations</h3>
              <Button 
                size="sm" 
                variant="outline" 
                onClick={openAddAff}
                className="h-8 gap-1 text-xs border-slate-200 hover:bg-slate-50 text-[#06224a]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Affiliation
              </Button>
            </div>

            {/* E. Suggested first affiliation import options */}
            {experience.length === 0 ? (
              <div className="space-y-4 py-3">
                <div className="rounded-lg bg-blue-50 border border-blue-100 p-4 text-center space-y-3">
                  <p className="text-xs text-blue-700 font-medium leading-relaxed">
                    Would you like to import your current profile details as your first affiliation entry?
                  </p>
                  <Button 
                    size="sm" 
                    onClick={handleImportProfileAffiliation}
                    className="bg-[#2563eb] text-white hover:bg-blue-600 text-xs font-bold border-none"
                  >
                    Use current profile information as affiliation
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground italic text-center">No affiliations configured. Click add or import to configure.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {experience.map((aff, i) => {
                  const hasCompany = !!(aff.company && aff.company.trim());
                  const hasRole = !!(aff.role && aff.role.trim());

                  if (!hasCompany && !hasRole) {
                    return (
                      <div key={aff.id || i} className="flex justify-between items-start border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                        <div>
                          <span className="font-bold text-sm text-destructive">Incomplete affiliation entry</span>
                        </div>
                        <div className="flex gap-1 shrink-0">
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-slate-500 hover:bg-slate-50" onClick={() => openEditAff(i)}>
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:bg-red-50" onClick={() => handleDeleteAffiliation(i)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={aff.id || i} className="flex justify-between items-start border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-800">{aff.company}</span>
                          {aff.showOnHeader && (
                            <span className="bg-blue-50 text-[#2563eb] text-[9px] font-bold px-2 py-0.5 rounded border border-blue-100">
                              Profile Header
                            </span>
                          )}
                          {aff.primary && (
                            <span className="bg-slate-50 text-slate-600 text-[9px] font-bold px-2 py-0.5 rounded border border-slate-200">
                              Primary
                            </span>
                          )}
                          {(aff.currentlyWorking || aff.end === "Present") && (
                            <span className="bg-green-50 text-green-700 text-[9px] font-bold px-2 py-0.5 rounded border border-green-100">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-600">
                          {aff.role}{aff.department ? ` · ${aff.department}` : ""}
                        </p>
                        {aff.location && (
                          <p className="text-xs text-slate-500">{aff.location}</p>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                          {aff.start} – {aff.end || "Present"}
                        </p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-slate-500 hover:text-slate-700 hover:bg-slate-50" onClick={() => openEditAff(i)}>
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-red-50" onClick={() => handleDeleteAffiliation(i)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Education Section */}
          <div className="glass-card rounded-xl p-6 border border-border bg-white shadow-sm space-y-4">
            <div className="profile-inline-entry flex items-center justify-between gap-3 border-b pb-2">
              <h3 className="font-bold text-slate-800 text-base">Education history</h3>
              <Button 
                size="sm" 
                variant="outline" 
                onClick={openAddEdu}
                className="h-8 gap-1 text-xs border-slate-200 hover:bg-slate-50 text-[#06224a]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Education
              </Button>
            </div>

            {education.length === 0 ? (
              <p className="text-xs text-muted-foreground italic py-3 text-center">No education added yet.</p>
            ) : (
              <div className="space-y-4">
                {education.map((edu, i) => (
                  <div key={edu.id || i} className="flex justify-between items-start border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <div className="space-y-1">
                      <span className="font-bold text-sm text-slate-800">{edu.degree}</span>
                      <p className="text-xs font-semibold text-slate-600">
                        {edu.institution}{edu.field ? ` · ${edu.field}` : ""}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {edu.start} – {edu.end || "Present"}
                      </p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-slate-500 hover:text-slate-700 hover:bg-slate-50" onClick={() => openEditEdu(i)}>
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-red-50" onClick={() => handleDeleteEducation(i)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Research Interests Section */}
          <div className="glass-card rounded-xl p-6 border border-border bg-white shadow-sm space-y-4">
            <div className="profile-inline-entry flex items-center justify-between gap-3 border-b pb-2">
              <h3 className="font-bold text-slate-800 text-base">Research Interests</h3>
              <Button 
                size="sm" 
                variant="outline" 
                onClick={() => {
                  setInterestInput("");
                  setIsInterestOpen(true);
                }}
                className="h-8 gap-1 text-xs border-slate-200 hover:bg-slate-50 text-[#06224a]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Interest
              </Button>
            </div>

            {scholarProfile.researchAreas.length === 0 ? (
              <p className="text-xs text-muted-foreground italic py-3 text-center">No research interests added yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2 py-1">
                {scholarProfile.researchAreas.map((area) => (
                  <Badge key={area} variant="secondary" className="text-sm px-3 py-1 bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 rounded-lg">
                    {area}
                    <button 
                      onClick={() => handleDeleteInterest(area)}
                      className="text-slate-400 hover:text-destructive text-[11px] font-bold ml-1.5 focus:outline-none"
                    >
                      ×
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Right sidebar Column */}
        <div className="space-y-6">
          
          {/* Profile Completeness Card */}
          <div className="glass-card rounded-xl p-6 border border-border bg-white shadow-sm space-y-4">
            <h3 className="font-bold text-slate-800 text-base">Profile Completeness</h3>
            
            {/* Completion metrics progress */}
            <div className="flex items-center gap-4">
              <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
                  <circle cx="18" cy="18" r="15.915" fill="none" stroke="#f1f5f9" strokeWidth="3.8" />
                  <circle 
                    cx="18" 
                    cy="18" 
                    r="15.915" 
                    fill="none" 
                    stroke={completenessState.stroke} 
                    strokeWidth="3.8" 
                    strokeDasharray={`${completenessPercent} ${100 - completenessPercent}`}
                    strokeDashoffset="100"
                    className="transition-all duration-300"
                  />
                </svg>
                <span className={`absolute text-sm font-black ${completenessState.textClass}`}>{completenessPercent}%</span>
              </div>
              <div>
                <p className={`text-xs font-semibold uppercase tracking-wider ${completenessState.textClass}`}>{completenessState.label}</p>
                <p className="text-sm font-bold text-slate-700 mt-0.5">{completedCount} of {totalCount} equally weighted tasks complete</p>
              </div>
            </div>

            {/* Checklist */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <Check className={`h-4 w-4 shrink-0 ${hasPersonalInfo ? 'text-green-500' : 'text-slate-300'}`} />
                  Personal Information
                </span>
                {!hasPersonalInfo && (
                  <button onClick={() => setIsEditProfileOpen(true)} className="text-[#2563eb] hover:underline font-bold">Fix</button>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <Check className={`h-4 w-4 shrink-0 ${hasResearchIdentity ? 'text-green-500' : 'text-slate-300'}`} />
                  Research Identity
                </span>
                {!hasResearchIdentity && (
                  <button onClick={() => openAddLink("orcid")} className="text-[#2563eb] hover:underline font-bold">Add</button>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <Check className={`h-4 w-4 shrink-0 ${hasAffiliations ? 'text-green-500' : 'text-slate-300'}`} />
                  Affiliations Timeline
                </span>
                {!hasAffiliations && (
                  <button onClick={openAddAff} className="text-[#2563eb] hover:underline font-bold">Add</button>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <Check className={`h-4 w-4 shrink-0 ${hasInterests ? 'text-green-500' : 'text-slate-300'}`} />
                  Research Interests Tags
                </span>
                {!hasInterests && (
                  <button onClick={() => setIsInterestOpen(true)} className="text-[#2563eb] hover:underline font-bold">Add</button>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <Check className={`h-4 w-4 shrink-0 ${hasPhoto ? 'text-green-500' : 'text-slate-300'}`} />
                  Profile Portrait Photo
                </span>
                {!hasPhoto && (
                  <button onClick={() => photoInputRef.current?.click()} className="text-[#2563eb] hover:underline font-bold">Upload</button>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <Check className={`h-4 w-4 shrink-0 ${hasBio ? 'text-green-500' : 'text-slate-300'}`} />
                  Biography Summary
                </span>
                {!hasBio && (
                  <button onClick={() => setIsEditProfileOpen(true)} className="text-[#2563eb] hover:underline font-bold">Add</button>
                )}
              </div>
            </div>
          </div>

          {/* Contact & Links Section */}
          <div className="glass-card rounded-xl p-6 border border-border bg-white shadow-sm space-y-4">
            <h3 className="font-bold text-slate-800 text-base">Contact & Links</h3>

            <div className="space-y-3">
              {LINK_PLATFORMS.map((platform) => {
                const val = (scholarProfile as any)[platform.key];
                return (
                  <div key={platform.key} className="profile-inline-entry flex justify-between items-center gap-2 border-b border-slate-50 pb-2 last:border-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{platform.label}</p>
                      {val ? (
                        <p className="profile-external-value text-xs font-semibold text-slate-700 mt-0.5">{val}</p>
                      ) : (
                        <p className="text-xs text-muted-foreground italic mt-0.5">Not added</p>
                      )}
                    </div>
                    
                    <div className="flex gap-0.5 shrink-0 items-center">
                      {val ? (
                        <>
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-500 hover:bg-slate-50" onClick={() => handleCopyLink(val)}>
                            <Copy className="h-3 w-3" />
                          </Button>
                          {val.startsWith("http") && (
                            <a href={val} target="_blank" rel="noreferrer" className="flex items-center justify-center h-7 w-7 rounded-md text-slate-500 hover:bg-slate-50 hover:text-slate-700">
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-500 hover:bg-slate-50" onClick={() => openAddLink(platform.key)}>
                            <Edit className="h-3 w-3" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:bg-red-50" onClick={() => handleDeleteLink(platform.key)}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </>
                      ) : (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-[#2563eb] hover:bg-slate-50" onClick={() => openAddLink(platform.key)}>
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Profile Actions Section */}
          <div className="glass-card rounded-xl p-6 border border-border bg-white shadow-sm space-y-3">
            <h3 className="font-bold text-slate-800 text-base">Profile Actions</h3>
            <div className="grid grid-cols-1 gap-2.5">
              <Link to="/admin/download-studio" className="w-full">
                <Button variant="outline" className="w-full h-10 gap-2 border-slate-200 justify-start hover:bg-slate-50 text-slate-700 font-semibold">
                  <FileText className="h-4 w-4 text-[#2563eb]" /> Download Resume/CV
                </Button>
              </Link>
              <Button 
                onClick={handleExportPublications}
                variant="outline" 
                className="w-full h-10 gap-2 border-slate-200 justify-start hover:bg-slate-50 text-slate-700 font-semibold"
              >
                <Download className="h-4 w-4 text-[#2563eb]" /> Export Publications (.doc)
              </Button>
            </div>
          </div>

        </div>

      </div>

      {/* MODALS & OVERLAYS */}

      {/* 1. EDIT PROFILE MODAL */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-5 border-b flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-[#0f172a] text-lg">Edit Profile Details</h3>
              <button onClick={() => setIsEditProfileOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="profile-modal-grid grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Title Prefix</Label>
                  <Input 
                    value={profileForm.titlePrefix || ""} 
                    onChange={(e) => setProfileForm({ ...profileForm, titlePrefix: e.target.value })} 
                    placeholder="Dr. / Prof. / Assoc. Prof." 
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Full Name</Label>
                  <Input 
                    value={profileForm.fullName || ""} 
                    onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })} 
                  />
                </div>
              </div>

              <div className="profile-modal-grid grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Designation</Label>
                  <Input 
                    value={profileForm.designation || ""} 
                    onChange={(e) => setProfileForm({ ...profileForm, designation: e.target.value })} 
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Affiliation</Label>
                  <Input 
                    value={profileForm.affiliation || ""} 
                    onChange={(e) => setProfileForm({ ...profileForm, affiliation: e.target.value })} 
                  />
                </div>
              </div>

              <div className="profile-modal-grid grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Country/Location</Label>
                  <Input 
                    value={profileForm.country || ""} 
                    onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })} 
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Email Address</Label>
                  <Input 
                    type="email"
                    value={profileForm.email || ""} 
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} 
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-500 uppercase">Short Bio</Label>
                <Textarea 
                  value={profileForm.shortBio || ""} 
                  onChange={(e) => setProfileForm({ ...profileForm, shortBio: e.target.value.substring(0, 500) })} 
                  rows={3} 
                />
                <p className="text-[10px] text-right text-slate-400">{(profileForm.shortBio || "").length} / 500 characters</p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-500 uppercase">Long Biography</Label>
                <Textarea 
                  value={profileForm.longBio || ""} 
                  onChange={(e) => setProfileForm({ ...profileForm, longBio: e.target.value })} 
                  rows={4} 
                />
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t flex justify-end gap-2 shrink-0">
              <Button variant="ghost" onClick={() => setIsEditProfileOpen(false)}>Cancel</Button>
              <Button onClick={handleSaveProfile} className="bg-[#2563eb] text-white hover:bg-blue-600 border-none px-5 font-bold">Save Changes</Button>
            </div>
          </div>
        </div>
      )}

      {/* 2. AFFILIATION MODAL */}
      {isAffiliationOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-5 border-b flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-[#0f172a] text-lg">{editingAffIndex !== null ? "Edit Affiliation" : "Add Affiliation"}</h3>
              <button onClick={() => setIsAffiliationOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {/* Autofill option (F) */}
              <div className="flex justify-end">
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm" 
                  onClick={handleAutofillCurrentProfile}
                  className="text-xs font-bold border-slate-200 hover:bg-slate-50 gap-1.5 text-blue-600"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Use current profile details
                </Button>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-500 uppercase">Institution / University *</Label>
                <Input 
                  value={affForm.company} 
                  onChange={(e) => setAffForm({ ...affForm, company: e.target.value })} 
                  placeholder="e.g. University of Oxford"
                />
              </div>

              <div className="profile-modal-grid grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Role / Title *</Label>
                  <Input 
                    value={affForm.role} 
                    onChange={(e) => setAffForm({ ...affForm, role: e.target.value })} 
                    placeholder="e.g. Senior Researcher"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Department / Faculty</Label>
                  <Input 
                    value={affForm.department} 
                    onChange={(e) => setAffForm({ ...affForm, department: e.target.value })} 
                    placeholder="e.g. Department of Engineering"
                  />
                </div>
              </div>

              <div className="profile-modal-grid grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Location</Label>
                  <Input 
                    value={affForm.location} 
                    onChange={(e) => setAffForm({ ...affForm, location: e.target.value })} 
                    placeholder="Oxford, UK"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Start Year</Label>
                  <Input 
                    value={affForm.start} 
                    onChange={(e) => setAffForm({ ...affForm, start: e.target.value })} 
                    placeholder="2018"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-500 uppercase">End Year</Label>
                  <Input 
                    value={affForm.end} 
                    onChange={(e) => setAffForm({ ...affForm, end: e.target.value })} 
                    placeholder="Present / 2022"
                    disabled={affForm.currentlyWorking}
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="currentlyWorking"
                    checked={affForm.currentlyWorking}
                    onChange={(e) => setAffForm({ 
                      ...affForm, 
                      currentlyWorking: e.target.checked,
                      end: e.target.checked ? "Present" : (affForm.end === "Present" ? "" : affForm.end)
                    })}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <Label htmlFor="currentlyWorking" className="text-xs font-semibold text-slate-700 cursor-pointer">I currently work here</Label>
                </div>

                {/* Show on Profile Header Checkbox (C) */}
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="showOnHeader"
                    checked={affForm.showOnHeader}
                    onChange={(e) => setAffForm({ ...affForm, showOnHeader: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <Label htmlFor="showOnHeader" className="text-xs font-semibold text-slate-700 cursor-pointer">Show this affiliation on profile header</Label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="primaryAff"
                    checked={affForm.primary}
                    onChange={(e) => setAffForm({ ...affForm, primary: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <Label htmlFor="primaryAff" className="text-xs font-semibold text-slate-700 cursor-pointer">Mark as Primary Affiliation</Label>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t flex justify-end gap-2 shrink-0">
              <Button variant="ghost" onClick={() => setIsAffiliationOpen(false)}>Cancel</Button>
              <Button onClick={handleSaveAffiliation} className="bg-[#2563eb] text-white hover:bg-blue-600 border-none px-5 font-bold">Save Affiliation</Button>
            </div>
          </div>
        </div>
      )}

      {/* 3. EDUCATION MODAL */}
      {isEducationOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-5 border-b flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-[#0f172a] text-lg">{editingEduIndex !== null ? "Edit Education" : "Add Education"}</h3>
              <button onClick={() => setIsEducationOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-500 uppercase">Degree / Qualification *</Label>
                <Input 
                  value={eduForm.degree} 
                  onChange={(e) => setEduForm({ ...eduForm, degree: e.target.value })} 
                  placeholder="e.g. Master of Business Administration"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-500 uppercase">Institution / University *</Label>
                <Input 
                  value={eduForm.institution} 
                  onChange={(e) => setEduForm({ ...eduForm, institution: e.target.value })} 
                  placeholder="e.g. London School of Economics"
                />
              </div>

              <div className="profile-modal-grid grid grid-cols-3 gap-3">
                <div className="space-y-1.5 col-span-1">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Start Year</Label>
                  <Input 
                    value={eduForm.start} 
                    onChange={(e) => setEduForm({ ...eduForm, start: e.target.value })} 
                    placeholder="2010"
                  />
                </div>
                <div className="space-y-1.5 col-span-1">
                  <Label className="text-xs font-bold text-slate-500 uppercase">End Year</Label>
                  <Input 
                    value={eduForm.end} 
                    onChange={(e) => setEduForm({ ...eduForm, end: e.target.value })} 
                    placeholder="2012"
                  />
                </div>
                <div className="space-y-1.5 col-span-1">
                  <Label className="text-xs font-bold text-slate-500 uppercase">Field of study</Label>
                  <Input 
                    value={eduForm.field} 
                    onChange={(e) => setEduForm({ ...eduForm, field: e.target.value })} 
                    placeholder="Finance / CS"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t flex justify-end gap-2 shrink-0">
              <Button variant="ghost" onClick={() => setIsEducationOpen(false)}>Cancel</Button>
              <Button onClick={handleSaveEducation} className="bg-[#2563eb] text-white hover:bg-blue-600 border-none px-5 font-bold">Save Education</Button>
            </div>
          </div>
        </div>
      )}

      {/* 4. RESEARCH INTEREST MODAL */}
      {isInterestOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm overflow-hidden flex flex-col">
            <div className="p-4 border-b flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-[#0f172a] text-sm uppercase tracking-wider">Add Research Interest</h3>
              <button onClick={() => setIsInterestOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <Label className="text-xs font-semibold text-slate-600">Enter tag / area name</Label>
              <Input 
                value={interestInput}
                onChange={(e) => setInterestInput(e.target.value)}
                placeholder="e.g. Asset Pricing"
                onKeyDown={(e) => e.key === "Enter" && handleAddInterest()}
              />
            </div>
            <div className="p-3 bg-slate-50 border-t flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsInterestOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={handleAddInterest} className="bg-[#2563eb] text-white hover:bg-blue-600 border-none font-bold">Save Tag</Button>
            </div>
          </div>
        </div>
      )}

      {/* 5. CONTACT LINK MODAL */}
      {isLinkOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="p-4 border-b flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-[#0f172a] text-sm uppercase tracking-wider">
                Edit {LINK_PLATFORMS.find((p) => p.key === linkForm.platform)?.label} Link
              </h3>
              <button onClick={() => setIsLinkOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <Label className="text-xs font-semibold text-slate-600">Link URL / Profile Value</Label>
              <Input 
                value={linkForm.value}
                onChange={(e) => setLinkForm({ ...linkForm, value: e.target.value })}
                placeholder={LINK_PLATFORMS.find((p) => p.key === linkForm.platform)?.placeholder}
                onKeyDown={(e) => e.key === "Enter" && handleSaveLink()}
              />
            </div>
            <div className="p-3 bg-slate-50 border-t flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsLinkOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={handleSaveLink} className="bg-[#2563eb] text-white hover:bg-blue-600 border-none font-bold">Save Link</Button>
            </div>
          </div>
        </div>
      )}

      {/* 6. VIEW PUBLIC PROFILE QUICK VIEW POPUP */}
      {isQuickViewOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col text-left">
            
            {/* Modal Top Header */}
            <div className="p-4 border-b flex justify-between items-center bg-slate-50 shrink-0">
              <h3 className="font-bold text-[#0f172a] text-base">Public Profile Quick View</h3>
              <button onClick={() => setIsQuickViewOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body (Scrollable container) */}
            <div className="overflow-y-auto flex-1 p-6 space-y-6 bg-slate-50/50">
              
              {/* Profile Navy Header (I. Deduplicated prefix, selected header values used) */}
              <div className="h-auto py-5 rounded-xl bg-gradient-to-r from-[#06224a] to-[#073b77] flex flex-col sm:flex-row justify-between items-start sm:items-center px-6 gap-4 text-white">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 h-16 rounded-full border-2 border-white/20 overflow-hidden bg-slate-200 shrink-0">
                    {photoDataUrl ? (
                      <img src={photoDataUrl} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-600 font-bold bg-slate-100 text-xl">
                        {getScholarInitials(scholarProfile.fullName || scholarProfile.name)}
                      </div>
                    )}
                  </div>
                  <div className="space-y-0.5 min-w-0 text-left">
                    <h3 className="font-extrabold text-[16px] text-white truncate flex items-center gap-1.5">
                      {popupDisplayName}
                      <span className="bg-[#2563eb] text-[7px] font-black tracking-widest px-1.5 py-0.5 rounded uppercase border border-blue-400/30">VERIFIED</span>
                    </h3>
                    <p className="text-[11px] text-[#cbd5e1] font-medium truncate">{popupDesignation}</p>
                    <p className="text-[10px] text-[#cbd5e1]/80 truncate">{popupInstitution}</p>
                  </div>
                </div>
                <div className="text-right sm:text-right shrink-0">
                  <p className="text-xs text-[#cbd5e1]">{popupLocation}</p>
                  <p className="text-[10px] text-[#cbd5e1]/70">{scholarProfile.email}</p>
                </div>
              </div>

              {/* Grid content */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                
                {/* Stats and Quality info */}
                <div className="md:col-span-2 space-y-6">
                  {/* Research stats */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200/60 shadow-sm space-y-4">
                    <h4 className="font-bold text-slate-800 text-sm">Research Statistics</h4>
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                        <span className="text-lg font-black text-[#0f172a] block">{publications.length}</span>
                        <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block mt-0.5">Total Pubs</span>
                      </div>
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                        <span className="text-lg font-black text-[#0f172a] block">{researchMetrics.totalCitations || 0}</span>
                        <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block mt-0.5">Citations</span>
                      </div>
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                        <span className="text-lg font-black text-[#0f172a] block">{researchMetrics.hIndex || 0}</span>
                        <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block mt-0.5">h-index</span>
                      </div>
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                        <span className="text-lg font-black text-[#0f172a] block">{researchMetrics.scopusPublications || 0}</span>
                        <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block mt-0.5">Scopus Pubs</span>
                      </div>
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                        <span className="text-lg font-black text-[#0f172a] block">{researchMetrics.wosPublications || 0}</span>
                        <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block mt-0.5">WoS Pubs</span>
                      </div>
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                        <span className="text-lg font-black text-[#0f172a] block">{researchMetrics.i10Index || 0}</span>
                        <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block mt-0.5">i10-index</span>
                      </div>
                    </div>
                  </div>

                  {/* Publication Quality distribution */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200/60 shadow-sm space-y-3">
                    <h4 className="font-bold text-slate-800 text-sm">Publication Quality</h4>
                    <div className="flex items-center gap-6 justify-around">
                      <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                        <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
                          <circle cx="18" cy="18" r="15.915" fill="none" stroke="#f1f5f9" strokeWidth="4" />
                          <circle cx="18" cy="18" r="15.915" fill="none" stroke="oklch(0.65 0.18 155)" strokeWidth="4.2" strokeDasharray="40 60" strokeDashoffset="100" />
                          <circle cx="18" cy="18" r="15.915" fill="none" stroke="oklch(0.55 0.18 220)" strokeWidth="4.2" strokeDasharray="30 70" strokeDashoffset="60" />
                        </svg>
                        <div className="absolute flex flex-col items-center justify-center">
                          <span className="text-xs font-black text-slate-800 leading-none">{publications.length}</span>
                          <span className="text-[7px] text-slate-400 uppercase font-bold">Papers</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-[oklch(0.65_0.18_155)]" /> Q1: {researchMetrics.q1Publications || 0} papers</div>
                        <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-[oklch(0.55_0.18_220)]" /> Q2: {researchMetrics.q2Publications || 0} papers</div>
                        <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-[#fcd34d]" /> Q3: {researchMetrics.q3Publications || 0} papers</div>
                        <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-slate-300" /> Q4: {researchMetrics.q4Publications || 0} papers</div>
                      </div>
                    </div>
                  </div>

                  {/* Active projects list */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200/60 shadow-sm space-y-3">
                    <h4 className="font-bold text-slate-800 text-sm">Active Research Projects</h4>
                    {projects.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">No active projects added yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {projects.filter((p) => p.status === "Ongoing").map((p) => (
                          <div key={p.id} className="space-y-1.5">
                            <div className="flex justify-between text-xs font-bold text-slate-700">
                              <span className="truncate max-w-[85%]">{p.title}</span>
                              <span className="font-mono">{p.progress || 0}%</span>
                            </div>
                            <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-[#2563eb] h-full rounded-full" style={{ width: `${p.progress || 0}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right side coverage & links */}
                <div className="space-y-6">
                  {/* Indexing Coverage */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200/60 shadow-sm space-y-3">
                    <h4 className="font-bold text-slate-800 text-sm">Indexing Coverage</h4>
                    <div className="grid grid-cols-2 gap-2 text-center text-xs">
                      <div className="bg-slate-50 border rounded-lg p-2">
                        <span className="font-black text-slate-800 block">{researchMetrics.scopusPublications || 0}</span>
                        <span className="text-[8px] text-slate-400 uppercase font-bold">Scopus</span>
                      </div>
                      <div className="bg-slate-50 border rounded-lg p-2">
                        <span className="font-black text-slate-800 block">{researchMetrics.wosPublications || 0}</span>
                        <span className="text-[8px] text-slate-400 uppercase font-bold">WoS</span>
                      </div>
                      <div className="bg-slate-50 border rounded-lg p-2">
                        <span className="font-black text-slate-800 block">{researchMetrics.esciPublications || 0}</span>
                        <span className="text-[8px] text-slate-400 uppercase font-bold">ESCI</span>
                      </div>
                      <div className="bg-slate-50 border rounded-lg p-2">
                        <span className="font-black text-slate-800 block">{researchMetrics.sciPublications || 0}</span>
                        <span className="text-[8px] text-slate-400 uppercase font-bold">SCI</span>
                      </div>
                    </div>
                  </div>

                  {/* Research interest areas */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200/60 shadow-sm space-y-3">
                    <h4 className="font-bold text-slate-800 text-sm">Research Fields</h4>
                    {scholarProfile.researchAreas.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {scholarProfile.researchAreas.map((area) => (
                          <Badge key={area} className="text-[10px] px-2 py-0.5 bg-slate-100 text-slate-700 hover:bg-slate-100 border border-slate-200">
                            {area}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground italic">None added.</p>
                    )}
                  </div>
                </div>

              </div>
            </div>

            {/* Modal Bottom Buttons */}
            <div className="p-4 bg-slate-50 border-t flex justify-end gap-2 shrink-0">
              <Button variant="outline" onClick={() => setIsQuickViewOpen(false)}>Close</Button>
              <a href={getCanonicalScholarPath(publicIdentity.publicSlug)} target="_blank" rel="noreferrer">
                <Button className="bg-[#2563eb] text-white hover:bg-blue-600 border-none font-bold px-4 gap-1.5">
                  Open Public Page <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </a>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
