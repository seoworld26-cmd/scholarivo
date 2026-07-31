import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { PLATFORM_DESIGN_CHANGED_EVENT, SCHOLARIVO_DEFAULT_DESIGN_SETTINGS, getPublicDesignVariables, normalizePlatformDesignSettings, readPlatformDesignSettings, type PlatformDesignSettings } from "@/lib/platformDesignSettings";
import { readAuthoritativePlatformDesign, saveAuthoritativePlatformDesign } from "@/lib/platformDesignGateway";
import { repositoryMode } from "@/lib/supabaseClient";
import { useAuthentication } from "@/context/CurrentUserContext";

interface PlatformDesignContextValue {
  settings: PlatformDesignSettings; savedSettings: PlatformDesignSettings; previewActive: boolean;
  isLoading: boolean; error?: string;
  preview: (settings: PlatformDesignSettings) => void; cancelPreview: () => void;
  save: (settings: PlatformDesignSettings, updatedBy: string) => Promise<PlatformDesignSettings>;
}
const PlatformDesignContext = createContext<PlatformDesignContextValue | undefined>(undefined);

export function PlatformDesignProvider({ children }: { children: ReactNode }) {
  const authentication = useAuthentication();
  const [savedSettings, setSavedSettings] = useState(() => repositoryMode === "local-development" ? readPlatformDesignSettings() : SCHOLARIVO_DEFAULT_DESIGN_SETTINGS);
  const [previewSettings, setPreviewSettings] = useState<PlatformDesignSettings>();
  const [isLoading, setLoading] = useState(repositoryMode === "supabase");
  const [error, setError] = useState<string>();
  useEffect(() => {
    let active = true;
    const refresh = () => {
      readAuthoritativePlatformDesign()
        .then(value => {
          if (!active) return;
          setSavedSettings(value);
          setPreviewSettings(undefined);
          setError(undefined);
        })
        .catch(reason => {
          if (active) setError(reason instanceof Error ? reason.message : "Public design settings could not be loaded.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    refresh();
    const storage = (event: StorageEvent) => { if (event.key === "scholarivo_platform_settings") refresh(); };
    window.addEventListener(PLATFORM_DESIGN_CHANGED_EVENT, refresh); window.addEventListener("storage", storage);
    return () => { active = false; window.removeEventListener(PLATFORM_DESIGN_CHANGED_EVENT, refresh); window.removeEventListener("storage", storage); };
  }, []);
  const save = useCallback(async (value: PlatformDesignSettings, updatedBy: string) => {
    const saved = await saveAuthoritativePlatformDesign(value, updatedBy, authentication.scholarId);
    setSavedSettings(saved);
    setPreviewSettings(undefined);
    setError(undefined);
    return saved;
  }, [authentication.scholarId]);
  const preview = useCallback((value: PlatformDesignSettings) => setPreviewSettings(normalizePlatformDesignSettings(value)), []);
  const cancelPreview = useCallback(() => setPreviewSettings(undefined), []);
  const settings = previewSettings || savedSettings;
  const value = useMemo(() => ({ settings, savedSettings, previewActive: Boolean(previewSettings), isLoading, error, preview, cancelPreview, save }), [settings, savedSettings, previewSettings, isLoading, error, preview, cancelPreview, save]);
  return <PlatformDesignContext.Provider value={value}>{children}</PlatformDesignContext.Provider>;
}

export function usePlatformDesign() { const context = useContext(PlatformDesignContext); if (!context) throw new Error("usePlatformDesign must be used within PlatformDesignProvider"); return context; }
export function usePublicDesignStyle() { const { settings } = usePlatformDesign(); return useMemo(() => getPublicDesignVariables(settings), [settings]); }

export function PublicDesignOverrideProvider({ settings, children }: { settings: PlatformDesignSettings; children: ReactNode }) {
  const current = usePlatformDesign();
  const value = useMemo(() => ({ ...current, settings, savedSettings: settings, previewActive: false, isLoading: false }), [current, settings]);
  return <PlatformDesignContext.Provider value={value}>{children}</PlatformDesignContext.Provider>;
}
