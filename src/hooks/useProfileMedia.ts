import { useEffect, useState } from "react";
import { useAuthentication } from "@/context/CurrentUserContext";
import { getSupabaseClient, repositoryMode } from "@/lib/supabaseClient";

export interface CVMeta {
  name: string;
  size: number;
  uploadedAt: string;
  dataUrl?: string;
}

const PHOTO_KEY = "scholarivo_profile_photo";
const CV_KEY = "scholarivo_cv_meta";
const PUBLIC_ASSET_BUCKET = "scholar-public-assets";
const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_PROFILE_IMAGE_DIMENSION = 8192;
const PROFILE_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const readLocalPhoto = () => {
  if (repositoryMode !== "local-development") return null;
  try { return localStorage.getItem(PHOTO_KEY); } catch { return null; }
};

const validateImageDimensions = async (file: File) => {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    bitmap.close();
    if (!width || !height || width > MAX_PROFILE_IMAGE_DIMENSION || height > MAX_PROFILE_IMAGE_DIMENSION) {
      throw new Error(`Profile images must be no larger than ${MAX_PROFILE_IMAGE_DIMENSION} × ${MAX_PROFILE_IMAGE_DIMENSION} pixels.`);
    }
  }
};

const signedProfileImageUrl = async (objectPath: string) => {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.storage
    .from(PUBLIC_ASSET_BUCKET)
    .createSignedUrl(objectPath, 60 * 60);
  return error ? null : data.signedUrl;
};

export function useProfileMedia() {
  const authentication = useAuthentication();
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(readLocalPhoto);
  const [photoObjectPath, setPhotoObjectPath] = useState<string | null>(null);
  const [cvMeta, setCvMeta] = useState<CVMeta | null>(() => {
    if (repositoryMode !== "local-development") return null;
    try {
      const raw = localStorage.getItem(CV_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });

  useEffect(() => {
    if (repositoryMode !== "supabase" || !authentication.scholarId) return;
    let active = true;
    const hydrate = async () => {
      const client = getSupabaseClient();
      if (!client) return;
      const { data, error } = await client
        .from("profiles")
        .select("profile_photo_url")
        .eq("id", authentication.scholarId)
        .single();
      if (error || !active) return;
      const path = String(data?.profile_photo_url || "");
      setPhotoObjectPath(path || null);
      setPhotoDataUrl(path ? await signedProfileImageUrl(path) : null);
    };
    void hydrate();
    return () => { active = false; };
  }, [authentication.scholarId]);

  const uploadPhoto = async (file: File): Promise<string> => {
    if (!PROFILE_IMAGE_TYPES[file.type]) {
      throw new Error("Profile images must be JPEG, PNG, or WebP.");
    }
    if (file.size <= 0 || file.size > MAX_PROFILE_IMAGE_BYTES) {
      throw new Error("Profile images must be no larger than 5 MiB.");
    }
    await validateImageDimensions(file);

    if (repositoryMode === "supabase") {
      const client = getSupabaseClient();
      const scholarId = authentication.scholarId;
      if (!client || !scholarId) throw new Error("An authenticated scholar profile is required.");
      const extension = PROFILE_IMAGE_TYPES[file.type];
      const objectPath = `${scholarId}/profile-${Date.now()}.${extension}`;
      const upload = await client.storage.from(PUBLIC_ASSET_BUCKET).upload(objectPath, file, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      });
      if (upload.error) throw new Error("The profile image could not be uploaded.");
      const update = await client
        .from("profiles")
        .update({ profile_photo_url: objectPath, updated_at: new Date().toISOString() })
        .eq("id", scholarId)
        .select("id");
      if (update.error || !update.data?.length) {
        await client.storage.from(PUBLIC_ASSET_BUCKET).remove([objectPath]);
        throw new Error("The uploaded image could not be attached to your scholar profile.");
      }
      const signedUrl = await signedProfileImageUrl(objectPath);
      if (!signedUrl) {
        throw new Error("The image was saved, but a secure preview could not be created.");
      }
      const priorPath = photoObjectPath;
      setPhotoObjectPath(objectPath);
      setPhotoDataUrl(signedUrl);
      if (priorPath && priorPath.startsWith(`${scholarId}/`) && priorPath !== objectPath) {
        await client.storage.from(PUBLIC_ASSET_BUCKET).remove([priorPath]);
      }
      return signedUrl;
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        try { localStorage.setItem(PHOTO_KEY, dataUrl); } catch {}
        setPhotoDataUrl(dataUrl);
        resolve(dataUrl);
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });
  };

  const removePhoto = async () => {
    if (repositoryMode === "supabase") {
      const client = getSupabaseClient();
      const scholarId = authentication.scholarId;
      if (!client || !scholarId) throw new Error("An authenticated scholar profile is required.");
      const update = await client
        .from("profiles")
        .update({ profile_photo_url: null, updated_at: new Date().toISOString() })
        .eq("id", scholarId)
        .select("id");
      if (update.error || !update.data?.length) throw new Error("The profile image could not be removed.");
      if (photoObjectPath?.startsWith(`${scholarId}/`)) {
        await client.storage.from(PUBLIC_ASSET_BUCKET).remove([photoObjectPath]);
      }
      setPhotoObjectPath(null);
      setPhotoDataUrl(null);
      return;
    }
    try { localStorage.removeItem(PHOTO_KEY); } catch {}
    setPhotoDataUrl(null);
  };

  const uploadCV = (file: File): Promise<CVMeta> => {
    if (repositoryMode !== "local-development") {
      return Promise.reject(new Error(
        "CV upload remains disabled in Supabase mode until the private-file sharing workflow is live-validated.",
      ));
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const meta: CVMeta = {
          name: file.name,
          size: file.size,
          uploadedAt: new Date().toISOString(),
          dataUrl: reader.result as string,
        };
        try {
          localStorage.setItem(CV_KEY, JSON.stringify(meta));
        } catch {
          const fallback: CVMeta = { name: file.name, size: file.size, uploadedAt: meta.uploadedAt };
          try { localStorage.setItem(CV_KEY, JSON.stringify(fallback)); } catch {}
          setCvMeta(fallback);
          resolve(fallback);
          return;
        }
        setCvMeta(meta);
        resolve(meta);
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });
  };

  const removeCV = () => {
    if (repositoryMode !== "local-development") return;
    try { localStorage.removeItem(CV_KEY); } catch {}
    setCvMeta(null);
  };

  const downloadCV = () => {
    if (!cvMeta?.dataUrl || repositoryMode !== "local-development") return;
    const a = document.createElement("a");
    a.href = cvMeta.dataUrl;
    a.download = cvMeta.name;
    a.click();
  };

  return {
    photoDataUrl,
    cvMeta,
    uploadPhoto,
    removePhoto,
    uploadCV,
    removeCV,
    downloadCV,
    cvStorageMode: repositoryMode === "local-development" ? "local-development" : "disabled-pending-validation",
  };
}
