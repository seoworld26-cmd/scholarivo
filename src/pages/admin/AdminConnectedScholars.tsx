import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Building2, MapPin, BookOpen, TrendingUp, Calendar, ExternalLink, UserMinus, Users, Network } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { publications, projects, experience, awards, galleryItems } from "@/data/mockData";

const CONNECTED_SCHOLARS_KEY = "scholarivo_connected_scholars";

interface ConnectedScholar {
  id: string;
  name: string;
  designation: string;
  affiliation: string;
  country: string;
  researchAreas: string[];
  totalPublications: number;
  totalCitations: number;
  hIndex: number;
  connectedDate: string;
}

// Demo connected scholar for initial state
const demoConnectedScholar: ConnectedScholar = {
  id: "scholar-connected-1",
  name: "Prof. Sarah Chen",
  designation: "Associate Professor of Finance",
  affiliation: "National University of Singapore",
  country: "Singapore",
  researchAreas: ["Sustainable Finance", "Climate Risk", "Green Bonds"],
  totalPublications: 68,
  totalCitations: 1240,
  hIndex: 18,
  connectedDate: "2026-07-04",
};

export function AdminConnectedScholars() {
  const [connectedScholars, setConnectedScholars] = useState<ConnectedScholar[]>([]);
  const [selectedScholar, setSelectedScholar] = useState<ConnectedScholar | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [removeScholar, setRemoveScholar] = useState<ConnectedScholar | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(CONNECTED_SCHOLARS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setConnectedScholars(parsed);
        } else {
          // Use demo data if empty
          setConnectedScholars([demoConnectedScholar]);
          localStorage.setItem(CONNECTED_SCHOLARS_KEY, JSON.stringify([demoConnectedScholar]));
        }
      } else {
        // Use demo data on first load
        setConnectedScholars([demoConnectedScholar]);
        localStorage.setItem(CONNECTED_SCHOLARS_KEY, JSON.stringify([demoConnectedScholar]));
      }
    } catch {
      setConnectedScholars([demoConnectedScholar]);
      localStorage.setItem(CONNECTED_SCHOLARS_KEY, JSON.stringify([demoConnectedScholar]));
    }
  }, []);

  const handleViewProfile = (scholar: ConnectedScholar) => {
    setSelectedScholar(scholar);
    setProfileOpen(true);
  };

  const handleRemoveClick = (scholar: ConnectedScholar) => {
    setRemoveScholar(scholar);
    setRemoveOpen(true);
  };

  const handleRemoveConfirm = () => {
    if (!removeScholar) return;
    const updated = connectedScholars.filter((s) => s.id !== removeScholar.id);
    setConnectedScholars(updated);
    try {
      localStorage.setItem(CONNECTED_SCHOLARS_KEY, JSON.stringify(updated));
    } catch {}
    toast.success("Connection removed");
    setRemoveOpen(false);
    setRemoveScholar(null);
  };

  // Empty state
  if (connectedScholars.length === 0) {
    return (
      <div className="p-6 max-w-3xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold">Connected Scholars</h1>
          <p className="text-muted-foreground mt-0.5">View and manage your Scholarivo Network connections.</p>
        </div>

        <div className="glass-card rounded-xl p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto">
            <Users className="h-8 w-8 text-muted-foreground" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-semibold">No connected scholars yet</h2>
            <p className="text-muted-foreground text-sm">
              When another Scholarivo Scholar accepts your connection request, they will appear here.
            </p>
          </div>
          <Link to="/network">
            <Button className="gap-2">
              <Network className="h-4 w-4" />
              Explore Scholarivo Network
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Connected Scholars</h1>
        <p className="text-muted-foreground mt-0.5">View and manage your Scholarivo Network connections.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {connectedScholars.map((scholar) => (
          <div
            key={scholar.id}
            className="glass-card rounded-xl p-5 space-y-4"
          >
            {/* Header */}
            <div className="flex items-start gap-3">
              <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <span className="text-lg font-bold text-primary">
                  {scholar.name.split(" ").map((n) => n[0]).slice(0, 2).join("")}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-foreground leading-tight">{scholar.name}</h3>
                <p className="text-sm text-muted-foreground truncate">{scholar.designation}</p>
              </div>
            </div>

            {/* Institution and Country */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Building2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate text-sm">{scholar.affiliation}</span>
              </div>
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="text-sm">{scholar.country}</span>
              </div>
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span className="text-sm">Connected {scholar.connectedDate}</span>
              </div>
            </div>

            {/* Research areas */}
            <div className="flex flex-wrap gap-1">
              {scholar.researchAreas.slice(0, 3).map((area) => (
                <Badge key={area} variant="outline" className="text-xs">
                  {area}
                </Badge>
              ))}
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-3 gap-2 py-2 border-t border-border/50">
              <div className="text-center">
                <div className="flex items-center justify-center gap-0.5">
                  <BookOpen className="h-3 w-3 text-primary" />
                  <span className="text-sm font-bold text-foreground">{scholar.totalPublications}</span>
                </div>
                <p className="text-[10px] text-muted-foreground">Publications</p>
              </div>
              <div className="text-center">
                <div className="flex items-center justify-center gap-0.5">
                  <TrendingUp className="h-3 w-3 text-primary" />
                  <span className="text-sm font-bold text-foreground">{scholar.totalCitations}</span>
                </div>
                <p className="text-[10px] text-muted-foreground">Citations</p>
              </div>
              <div className="text-center">
                <span className="text-sm font-bold text-foreground">h-{scholar.hIndex}</span>
                <p className="text-[10px] text-muted-foreground">Index</p>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex gap-2">
              <Button
                variant="default"
                size="sm"
                className="flex-1 gap-1"
                onClick={() => handleViewProfile(scholar)}
              >
                <ExternalLink className="h-3 w-3" />
                View Shared Profile
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="gap-1 text-destructive hover:text-destructive"
                onClick={() => handleRemoveClick(scholar)}
              >
                <UserMinus className="h-3 w-3" />
                Remove
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Shared Profile Modal */}
      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="text-sm font-bold text-primary">
                  {selectedScholar?.name.split(" ").map((n) => n[0]).slice(0, 2).join("")}
                </span>
              </div>
              <span>Shared Scholar Profile</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-6 pt-4">
            {/* Scholar info */}
            <div className="glass-card rounded-lg p-4 space-y-2">
              <h3 className="font-semibold">{selectedScholar?.name}</h3>
              <p className="text-sm text-muted-foreground">{selectedScholar?.designation}</p>
              <p className="text-sm text-muted-foreground">{selectedScholar?.affiliation}</p>
              <div className="flex flex-wrap gap-1 pt-2">
                {selectedScholar?.researchAreas.map((area) => (
                  <Badge key={area} variant="outline" className="text-xs">{area}</Badge>
                ))}
              </div>
            </div>

            {/* Publications Section */}
            <div className="space-y-3">
              <h4 className="font-semibold text-sm flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                Publications
              </h4>
              <div className="space-y-2">
                {publications.slice(0, 3).map((pub) => (
                  <div key={pub.id} className="glass-card rounded-lg p-3">
                    <p className="text-sm font-medium leading-snug">{pub.title}</p>
                    <p className="text-xs text-muted-foreground mt-1">{pub.journal} · {pub.year}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Projects Section */}
            <div className="space-y-3">
              <h4 className="font-semibold text-sm">Projects</h4>
              <div className="space-y-2">
                {projects.slice(0, 2).map((proj) => (
                  <div key={proj.id} className="glass-card rounded-lg p-3">
                    <p className="text-sm font-medium">{proj.title}</p>
                    <p className="text-xs text-muted-foreground mt-1">{proj.shortDescription}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Experience Section */}
            <div className="space-y-3">
              <h4 className="font-semibold text-sm">Experience</h4>
              <div className="space-y-2">
                {experience.slice(0, 2).map((exp) => (
                  <div key={exp.id} className="glass-card rounded-lg p-3">
                    <p className="text-sm font-medium">{exp.position}</p>
                    <p className="text-xs text-muted-foreground">{exp.organisation} · {exp.country}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Awards Section */}
            <div className="space-y-3">
              <h4 className="font-semibold text-sm">Awards</h4>
              <div className="space-y-2">
                {awards.slice(0, 2).map((award) => (
                  <div key={award.id} className="glass-card rounded-lg p-3">
                    <p className="text-sm font-medium">{award.title}</p>
                    <p className="text-xs text-muted-foreground">{award.institution} · {award.year}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Gallery Section */}
            <div className="space-y-3">
              <h4 className="font-semibold text-sm">Gallery</h4>
              <div className="grid grid-cols-2 gap-2">
                {galleryItems.slice(0, 4).map((item) => (
                  <div key={item.id} className="glass-card rounded-lg p-3">
                    <p className="text-sm font-medium">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.category}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Remove Confirmation Dialog */}
      <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Connection?</AlertDialogTitle>
            <AlertDialogDescription>
              This scholar will be removed from your Scholarivo Network connections.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemoveConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove Connection
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
