import React, { useState, useEffect, useRef } from "react";
import { useScholarData } from "@/context/ScholarDataContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Upload,
  AlertTriangle,
  Database,
  History,
  ShieldAlert,
  ShieldCheck,
  Loader2,
  Trash2,
  Users,
  Info,
  FileText
} from "lucide-react";
import {
  datasetRepository,
  initDatasetDB,
  verifyDatasetDatabaseSchema,
  createSafeTransaction,
  DATASET_STORES,
} from "../../lib/researchIntelligenceDatasetRepository";
import type {
  EditionLinkRepairProposal,
  ScientistDatasetEdition,
  ScholarDatasetMatch,
} from "../../lib/researchIntelligenceDatasetRepository";
import type { ParsedValidation } from "../../lib/topScientistsDatasetParser";

const initialSlotsState = {
  career: { file: null, status: 'Empty' as const },
  single_year: { file: null, status: 'Empty' as const },
  career_threshold: { file: null, status: 'Empty' as const },
  single_threshold: { file: null, status: 'Empty' as const },
  career_maxlog: { file: null, status: 'Empty' as const },
  single_maxlog: { file: null, status: 'Empty' as const },
  faq: { file: null, status: 'Empty' as const }
};

interface UploadSlotState {
  file: File | null;
  status: 'Empty' | 'Selected' | 'Waiting for validation' | 'Reading workbook' | 'Mapping columns' | 'Validating records' | 'Ready to import' | 'Valid with warnings' | 'Invalid' | 'Validation failed';
  validation?: ParsedValidation;
  progress?: number;
  message?: string;
  errorMessage?: string;
  csvProgress?: {
    bytesProcessed: number;
    fileSize: number;
    percentage: number;
    rowsProcessed: number;
    validRows: number;
    malformedRows: number;
    duplicateRows: number;
  };
}

// This dataset centre is platform-owner only and must not be accessible to normal scholar accounts in production.
export function AdminDatasets() {
  const { scholarProfile } = useScholarData();
  const [activeTab, setActiveTab] = useState<'upload' | 'history' | 'matches'>('upload');
  const [editions, setEditions] = useState<ScientistDatasetEdition[]>([]);
  const [matches, setMatches] = useState<ScholarDatasetMatch[]>([]);
  const [expandedEditionId, setExpandedEditionId] = useState<string | null>(null);
  const [runningCheckId, setRunningCheckId] = useState<string | null>(null);
  const [auditedEditionIds, setAuditedEditionIds] = useState<Record<string, boolean>>({});
  const [runningRepairPreviewId, setRunningRepairPreviewId] = useState<string | null>(null);
  const [repairProposals, setRepairProposals] = useState<Record<string, EditionLinkRepairProposal>>({});
  const [confirmingRepairEditionId, setConfirmingRepairEditionId] = useState<string | null>(null);
  const [applyingRepairId, setApplyingRepairId] = useState<string | null>(null);
  
  // Active Web Worker tracking ref for validation and imports cancellation
  const activeWorkersRef = useRef<Record<string, Worker>>({});
  const auditInProgressRef = useRef(false);
  const repairPreviewInProgressRef = useRef(false);
  const repairApplyInProgressRef = useRef(false);
  const schemaErrorShownRef = useRef(false);

  // Superadmin Access Rules
  const isSuperAdmin =
    (scholarProfile as any)?.role === "superadmin" ||
    (scholarProfile as any)?.role === "platform_owner" ||
    (scholarProfile as any)?.currentUser?.role === "superadmin" ||
    (scholarProfile as any)?.currentUser?.role === "platform_owner" ||
    localStorage.getItem("scholarivo_super_admin_mode") === "true" ||
    localStorage.getItem("scholarivo_role") === "superadmin" ||
    import.meta.env.DEV;

  // Metadata state
  const [editionYear, setEditionYear] = useState<number>(2025);
  const [citationEndYear, setCitationEndYear] = useState<number>(2024);
  const [datasetDoi, setDatasetDoi] = useState<string>("10.17632/btchxktzyw.8");
  const [version, setVersion] = useState<string>("v8");
  const [snapshotDate, setSnapshotDate] = useState<string>("2025-08-01");
  const [sourceOrg, setSourceOrg] = useState<string>("Elsevier Data Repository");

  // File slot state mapping
  const [slots, setSlots] = useState<Record<string, UploadSlotState>>(initialSlotsState);

  const [importing, setImporting] = useState<boolean>(false);
  const [importProgress, setImportProgress] = useState<number>(0);
  const [importMessage, setImportMessage] = useState<string>("");

  const updateSlotState = (slot: string, newState: Partial<UploadSlotState> | null) => {
    setSlots(prev => {
      const updated = { ...prev };
      if (newState === null) {
        updated[slot] = { file: null, status: 'Empty' as const };
      } else {
        updated[slot] = { ...prev[slot], ...newState };
      }
      
      const meta: Record<string, any> = {};
      for (const key of Object.keys(updated)) {
        const s = updated[key];
        if (s.file && s.validation && s.validation.importSessionId) {
          meta[key] = {
            fileName: s.file.name,
            status: s.status,
            validation: s.validation
          };
        }
      }
      localStorage.setItem("scholarivo_dataset_slots_metadata", JSON.stringify(meta));
      
      return updated;
    });
  };

  const cleanUpStaleSession = async (slot: string, sessionId: string) => {
    try {
      if (slot === "career" || slot === "single_year") {
        await datasetRepository.deleteRecordsBySession("scientist_author_records", sessionId);
      } else if (slot === "career_threshold" || slot === "single_threshold") {
        await datasetRepository.deleteRecordsBySession("scientist_thresholds", sessionId);
      } else if (slot === "career_maxlog" || slot === "single_maxlog") {
        await datasetRepository.deleteRecordsBySession("scientist_maxlog_values", sessionId);
      } else if (slot === "faq") {
        const editionId = `edition_${editionYear}`;
        await datasetRepository.deleteFaqDocument(`${editionId}_faq`);
      }
      await datasetRepository.deleteImportSession(sessionId);
    } catch (err) {
      console.error(`Failed to clean up stale session for slot ${slot}:`, err);
    }
  };

  const reconcileSlots = async (currentEditionYear: number) => {
    const stored = localStorage.getItem("scholarivo_dataset_slots_metadata");
    if (!stored) {
      setSlots(initialSlotsState);
      return;
    }
    try {
      const parsed = JSON.parse(stored);
      const updatedSlots: Record<string, UploadSlotState> = {
        career: { file: null, status: 'Empty' as const },
        single_year: { file: null, status: 'Empty' as const },
        career_threshold: { file: null, status: 'Empty' as const },
        single_threshold: { file: null, status: 'Empty' as const },
        career_maxlog: { file: null, status: 'Empty' as const },
        single_maxlog: { file: null, status: 'Empty' as const },
        faq: { file: null, status: 'Empty' as const }
      };
      
      for (const key of Object.keys(initialSlotsState)) {
        const slotMeta = parsed[key];
        if (slotMeta && slotMeta.validation && slotMeta.validation.importSessionId) {
          const sessionId = slotMeta.validation.importSessionId;
          const editionId = `edition_${currentEditionYear}`;
          
          let exists = false;
          const db = await initDatasetDB();
          
          if (key === "career" || key === "single_year") {
            exists = await new Promise<boolean>((resolve) => {
              const transaction = createSafeTransaction(db, DATASET_STORES.authors, "readonly", key, sessionId);
              const store = transaction.objectStore(DATASET_STORES.authors);
              const index = store.index("importSessionId");
              const request = index.openCursor(IDBKeyRange.only(sessionId));
              request.onsuccess = (e: any) => {
                const cursor = e.target.result;
                resolve(!!cursor && cursor.value.editionId === editionId);
              };
              request.onerror = () => resolve(false);
            });
          } else if (key === "career_threshold" || key === "single_threshold") {
            exists = await new Promise<boolean>((resolve) => {
              const transaction = createSafeTransaction(db, DATASET_STORES.thresholds, "readonly", key, sessionId);
              const store = transaction.objectStore(DATASET_STORES.thresholds);
              const index = store.index("importSessionId");
              const request = index.openCursor(IDBKeyRange.only(sessionId));
              request.onsuccess = (e: any) => {
                const cursor = e.target.result;
                resolve(!!cursor && cursor.value.editionId === editionId);
              };
              request.onerror = () => resolve(false);
            });
          } else if (key === "career_maxlog" || key === "single_maxlog") {
            exists = await new Promise<boolean>((resolve) => {
              const transaction = createSafeTransaction(db, DATASET_STORES.maxlog, "readonly", key, sessionId);
              const store = transaction.objectStore(DATASET_STORES.maxlog);
              const index = store.index("importSessionId");
              const request = index.openCursor(IDBKeyRange.only(sessionId));
              request.onsuccess = (e: any) => {
                const cursor = e.target.result;
                resolve(!!cursor && cursor.value.editionId === editionId);
              };
              request.onerror = () => resolve(false);
            });
          } else if (key === "faq") {
            exists = await new Promise<boolean>((resolve) => {
              const transaction = createSafeTransaction(db, DATASET_STORES.faq, "readonly", key, sessionId);
              const store = transaction.objectStore(DATASET_STORES.faq);
              const request = store.get(`${editionId}_faq`);
              request.onsuccess = () => {
                resolve(!!request.result && request.result.importSessionId === sessionId);
              };
              request.onerror = () => resolve(false);
            });
          }
          
          if (exists) {
            updatedSlots[key] = {
              file: new File([], slotMeta.fileName || "persisted_file"),
              status: slotMeta.status || "Ready to import",
              validation: slotMeta.validation
            };
          } else {
            updatedSlots[key] = { file: null, status: 'Empty' as const };
          }
        } else {
          updatedSlots[key] = { file: null, status: 'Empty' as const };
        }
      }
      
      setSlots(updatedSlots);
    } catch (err) {
      console.error("Error reconciling slots:", err);
      setSlots(initialSlotsState);
    }
  };

  useEffect(() => {
    loadEditions();
    loadMatches();
    reconcileSlots(editionYear);
    
  }, [editionYear]);

  const loadEditions = async (preserveAuditState = false) => {
    try {
      const data = await datasetRepository.getEditions();
      setEditions(data);
      if (!preserveAuditState) setAuditedEditionIds({});
    } catch (e) {
      console.error("Failed to load dataset editions:", e);
      if (!schemaErrorShownRef.current) {
        schemaErrorShownRef.current = true;
        toast.error("Dataset Centre storage could not be upgraded safely. Existing data was not cleared. Close other Scholarivo tabs and reload.");
      }
    }
  };

  const loadMatches = async () => {
    try {
      const data = await datasetRepository.getAllMatches();
      setMatches(data);
    } catch (e) {
      console.error("Failed to load scholar matches:", e);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center space-y-4 max-w-lg mx-auto select-none">
        <ShieldAlert className="h-16 w-16 text-rose-500 shrink-0" />
        <h2 className="text-xl font-bold text-slate-800">Access Denied</h2>
        <p className="text-xs text-slate-500 leading-relaxed bg-rose-50 border border-rose-100 p-3 rounded-xl">
          This dataset centre is platform-owner only and must not be accessible to normal scholar accounts in production. Superadmin mode or developer environment override is required.
        </p>
      </div>
    );
  }

  // Safe file selection handler
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, slot: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // File size warning limit 50MB
    const limit = 50 * 1024 * 1024;
    if (file.size > limit) {
      toast.warning("File is larger than 50MB. Upload and validation might take slightly longer.");
    }

    updateSlotState(slot, { file, status: 'Selected', validation: undefined, csvProgress: undefined });
  };

  // Safe background worker validation trigger
  const validateFile = async (slot: string, targetSheetName?: string) => {
    const slotState = slots[slot];
    if (!slotState || !slotState.file) return;

    console.log(`[Scholarivo Dataset Import] File selected: ${slotState.file.name} for slot ${slot}`);

    // Clean up any previous session before validating again
    if (slotState.validation?.importSessionId) {
      await cleanUpStaleSession(slot, slotState.validation.importSessionId);
    }

    try {
      await verifyDatasetDatabaseSchema();
    } catch (err: any) {
      console.error("[Scholarivo IDB] Preflight store verification failed:", err);
      const isSchemaErr = err.name === "StorageSchemaError";
      updateSlotState(slot, {
        status: 'Validation failed',
        errorMessage: err.message || "Scholarivo local dataset storage is incomplete.",
        message: isSchemaErr ? "Storage schema error" : "Validation failed"
      });
      toast.error(err.message || "Scholarivo local dataset storage is incomplete.");
      return;
    }

    updateSlotState(slot, {
      status: 'Waiting for validation',
      errorMessage: undefined,
      validation: undefined,
      csvProgress: undefined
    });

    try {
      console.log(`[Scholarivo Dataset Import] Papa Parse worker started for slot ${slot}`);
      const worker = new Worker(
        new URL("../../workers/topScientistsImport.worker.ts", import.meta.url),
        { type: "module" }
      );
      activeWorkersRef.current[slot] = worker;

      worker.onmessage = (msgEvent) => {
        const { status, progress, message, validation, error, csvProgress } = msgEvent.data;

        if (status === "progress") {
          let stageStatus: UploadSlotState['status'] = 'Waiting for validation';
          if (message.includes("Reading workbook") || message.includes("Reading CSV")) stageStatus = 'Reading workbook';
          else if (message.includes("Mapping columns") || message.includes("Validating CSV")) stageStatus = 'Mapping columns';
          else if (message.includes("Validating records") || message.includes("Parsing CSV")) stageStatus = 'Validating records';

          updateSlotState(slot, {
            status: stageStatus,
            progress,
            message,
            csvProgress: csvProgress || slots[slot].csvProgress
          });
        } else if (status === "success") {
          worker.terminate();
          delete activeWorkersRef.current[slot];

          const vStatus = validation.validationStatus;
          let finalStatus: UploadSlotState['status'] = 'Ready to import';
          if (vStatus === 'Invalid') {
            finalStatus = 'Validation failed';
          } else if (vStatus === 'Valid with warnings') {
            finalStatus = 'Valid with warnings';
          }

          console.log(`[Scholarivo Dataset Import] React slot status updated: ${slot} -> ${finalStatus}`);
          console.log(`[Scholarivo Dataset Import] Validation marked complete for slot ${slot}`);

          updateSlotState(slot, {
            status: finalStatus,
            validation,
            progress: 100,
            message: vStatus === 'Invalid' ? "Validation failed" : "Validation completed successfully",
            errorMessage: vStatus === 'Invalid' ? (validation.scaleWarning || "No valid dataset records were detected.") : undefined
          });

          // Present the correct toasts
          if (vStatus === 'Invalid') {
            toast.error("File validation failed. No valid dataset records were detected.");
          } else if (vStatus === 'Valid with warnings') {
            toast.warning("File validated with warnings. Review the results before import.");
          } else {
            toast.success("File validated successfully.");
          }

        } else if (status === "error") {
          worker.terminate();
          delete activeWorkersRef.current[slot];

          updateSlotState(slot, {
            status: 'Validation failed',
            errorMessage: error,
            message: "Validation failed"
          });
          toast.error("File validation failed. No valid dataset records were detected.");
        }
      };

      worker.onerror = (err) => {
        worker.terminate();
        delete activeWorkersRef.current[slot];
        console.error("Worker error details:", err);

        updateSlotState(slot, {
          status: 'Validation failed',
          errorMessage: "Background web worker crashed or was blocked.",
          message: "Validation failed"
        });
        toast.error("File validation failed. No valid dataset records were detected.");
      };

      const postData = {
        action: "validate_file",
        fileName: slotState.file.name,
        editionId: `edition_${editionYear}`,
        datasetType: slot,
        targetSheetName
      };

      if (slotState.file.name.toLowerCase().endsWith(".csv")) {
        // Send File directly for streaming Papa Parse validation
        worker.postMessage({
          ...postData,
          fileData: slotState.file
        });
      } else {
        const reader = new FileReader();
        reader.onload = (event) => {
          const arrayBuffer = event.target?.result as ArrayBuffer;
          worker.postMessage({
            ...postData,
            fileData: arrayBuffer
          });
        };
        reader.readAsArrayBuffer(slotState.file);
      }
    } catch (e: any) {
      console.error("Worker spawn exception:", e);
      updateSlotState(slot, {
        status: 'Validation failed',
        errorMessage: e.message || String(e),
        message: "Validation failed"
      });
      toast.error("File validation failed. No valid dataset records were detected.");
    }
  };

  // Safe validation cancellation
  const cancelValidation = async (slot: string) => {
    const worker = activeWorkersRef.current[slot];
    const sessionId = slots[slot]?.validation?.importSessionId;
    if (worker) {
      worker.terminate();
      delete activeWorkersRef.current[slot];
    }
    if (sessionId) {
      await cleanUpStaleSession(slot, sessionId);
    }
    updateSlotState(slot, null);
    toast.info("Validation cancelled.");
  };

  const handleSheetOverride = (slot: string, targetSheetName: string) => {
    updateSlotState(slot, {
      status: 'Selected',
      errorMessage: undefined,
      validation: undefined
    });
    validateFile(slot, targetSheetName);
  };

  const handleSaveEdition = async () => {
    const requiredSlots = ["career", "single_year", "career_threshold", "single_threshold", "career_maxlog", "single_maxlog", "faq"];
    const readyToSave = requiredSlots.every(key => {
      const s = slots[key];
      return s && s.validation && s.validation.importSessionId && 
        (s.status === 'Ready to import' || s.status === 'Valid with warnings');
    });

    if (!readyToSave) {
      toast.error("Complete and validate all required dataset files before saving the edition.");
      return;
    }

    setImporting(true);
    setImportProgress(20);
    setImportMessage("Saving Dataset Edition atomically...");

    const editionId = `edition_${editionYear}`;
    const now = new Date().toISOString();
    
    try {
      await verifyDatasetDatabaseSchema();
      // 1. Verify IndexedDB records exist for all sessions
      const db = await initDatasetDB();
      const sessionsCount: Record<string, number> = {};

      for (const key of requiredSlots) {
        const s = slots[key];
        const sessionId = s.validation!.importSessionId!;
        
        // 1a. Verify session exists in scientist_import_sessions and is valid
        const session = await datasetRepository.getImportSession(sessionId);
        if (!session) {
          throw new Error(`${s.validation?.fileName || key} import session is missing. Please select and validate the file again.`);
        }
        if (Number(session.editionYear) !== Number(editionYear)) {
          throw new Error(`${s.validation?.fileName || key} session belongs to a different edition year (${session.editionYear}). Please re-validate the file.`);
        }
        if (session.completionStatus !== "completed" || !session.checksum) {
          throw new Error(`${s.validation?.fileName || key} session validation is incomplete or missing checksum. Please revalidate.`);
        }

        let count = 0;
        if (key === "career" || key === "single_year") {
          count = await new Promise<number>((resolve) => {
            const transaction = createSafeTransaction(db, DATASET_STORES.authors, "readonly", key, sessionId);
            const store = transaction.objectStore(DATASET_STORES.authors);
            const index = store.index("importSessionId");
            const req = index.count(IDBKeyRange.only(sessionId));
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(0);
          });
        } else if (key === "career_threshold" || key === "single_threshold") {
          count = await new Promise<number>((resolve) => {
            const transaction = createSafeTransaction(db, DATASET_STORES.thresholds, "readonly", key, sessionId);
            const store = transaction.objectStore(DATASET_STORES.thresholds);
            const index = store.index("importSessionId");
            const req = index.count(IDBKeyRange.only(sessionId));
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(0);
          });
        } else if (key === "career_maxlog" || key === "single_maxlog") {
          count = await new Promise<number>((resolve) => {
            const transaction = createSafeTransaction(db, DATASET_STORES.maxlog, "readonly", key, sessionId);
            const store = transaction.objectStore(DATASET_STORES.maxlog);
            const index = store.index("importSessionId");
            const req = index.count(IDBKeyRange.only(sessionId));
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(0);
          });
        } else if (key === "faq") {
          count = await new Promise<number>((resolve) => {
            const transaction = createSafeTransaction(db, DATASET_STORES.faq, "readonly", key, sessionId);
            const store = transaction.objectStore(DATASET_STORES.faq);
            const req = store.get(`${editionId}_faq`);
            req.onsuccess = () => resolve(req.result && req.result.importSessionId === sessionId ? 1 : 0);
            req.onerror = () => resolve(0);
          });
        }
        
        if (count === 0) {
          let errorMsg = "Import session is missing. Please select and validate the file again.";
          if (key === "career_maxlog" || key === "single_maxlog") {
            errorMsg = `${key === "career_maxlog" ? "Career" : "Single-Year"} Max-Log import session is missing. Please select and validate the file again.`;
          } else if (key === "faq") {
            errorMsg = "FAQ methodology document was not stored successfully. Please upload it again.";
          } else if (key === "career_threshold" || key === "single_threshold") {
            errorMsg = `${key === "career_threshold" ? "Career" : "Single-Year"} threshold records were validated but their saved import session could not be found.`;
          } else {
            errorMsg = `${key === "career" ? "Career-Long" : "Single-Year"} Author import data is no longer available. Please revalidate the file.`;
          }
          throw new Error(errorMsg);
        }
        sessionsCount[key] = count;
      }

      setImportProgress(60);
      setImportMessage("Creating edition metadata...");

      // 2. Create edition record with status Processing
      const newEdition: ScientistDatasetEdition = {
        id: editionId,
        editionYear: Number(editionYear),
        citationEndYear: Number(citationEndYear),
        repositoryVersion: version,
        datasetTitle: `Science-Wide Citation Dataset Edition ${editionYear}`,
        datasetDoi: datasetDoi || "10.17632/btchxktzyw.8",
        sourceOrganisation: sourceOrg || "Elsevier BV",
        publishedAt: now.split("T")[0],
        snapshotDate: snapshotDate,
        importedAt: now,
        importedBy: (scholarProfile as any)?.authFull || "Platform Owner",
        status: 'processing' as const,
        careerFileName: slots["career"].file?.name || undefined,
        singleYearFileName: slots["single_year"].file?.name || undefined,
        careerThresholdFileName: slots["career_threshold"].file?.name || undefined,
        singleYearThresholdFileName: slots["single_threshold"].file?.name || undefined,
        careerMaxLogFileName: slots["career_maxlog"].file?.name || undefined,
        singleYearMaxLogFileName: slots["single_maxlog"].file?.name || undefined,
        faqFileName: slots["faq"].file?.name || undefined,
        careerRecordCount: sessionsCount["career"] || 0,
        singleYearRecordCount: sessionsCount["single_year"] || 0,
        checksumSummary: `career:${slots["career"].validation?.checksum || ""};singleyear:${slots["single_year"].validation?.checksum || ""}`,
        createdAt: now,
        updatedAt: now
      };

      await datasetRepository.saveEdition(newEdition);

      setImportProgress(85);
      setImportMessage("Finalizing atomic readiness status...");

      // 3. Mark edition Ready
      newEdition.status = 'ready' as const;
      newEdition.updatedAt = new Date().toISOString();
      await datasetRepository.saveEdition(newEdition);

      // Re-save/Clean up slots in state and local storage
      setSlots(initialSlotsState);
      localStorage.removeItem("scholarivo_dataset_slots_metadata");

      toast.success("Science-Wide Dataset Edition saved and finalized successfully!");
      loadEditions();
      setActiveTab("history");
    } catch (e: any) {
      console.error("Save failure details:", e);
      toast.error(e.message || "Failed to save edition. Please try again.");
    } finally {
      setImporting(false);
      setImportProgress(0);
      setImportMessage("");
    }
  };

  const cancelImport = () => {
    if (activeWorkersRef.current["import"]) {
      activeWorkersRef.current["import"].terminate();
      delete activeWorkersRef.current["import"];
    }
    setImporting(false);
    setImportProgress(0);
    setImportMessage("");
    toast.info("Import cancelled by user.");
  };

  const handleSetActive = async (edition: ScientistDatasetEdition) => {
    try {
      if (!canActivateEdition(edition)) {
        toast.error("This edition cannot be activated until all required components pass integrity verification.");
        return;
      }

      const updatedEditions = editions.map(ed => ({
        ...ed,
        status: ed.id === edition.id ? "active" as const : "archived" as const
      }));

      for (const ed of updatedEditions) {
        await datasetRepository.saveEdition(ed);
      }
      toast.success(`Edition ${edition.editionYear} marked as Active Current Edition!`);
      loadEditions();
    } catch (e) {
      toast.error("Failed to update status.");
    }
  };

  const handlePreviewLinkRepair = async (edition: ScientistDatasetEdition) => {
    if (repairPreviewInProgressRef.current) return;
    repairPreviewInProgressRef.current = true;
    setRunningRepairPreviewId(edition.id);
    try {
      const proposal = await datasetRepository.discoverEditionComponentCandidates(edition);
      setRepairProposals(current => ({ ...current, [edition.id]: proposal }));
      toast.success("Dry-run link repair proposal generated. No links were changed.");
    } catch (error: any) {
      console.error("Failed to generate dry-run link repair proposal:", error);
      toast.error(error?.message || "Unable to generate the repair proposal.");
    } finally {
      repairPreviewInProgressRef.current = false;
      setRunningRepairPreviewId(null);
    }
  };

  const downloadRepairProposal = (proposal: EditionLinkRepairProposal) => {
    const blob = new Blob([JSON.stringify(proposal, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${proposal.editionId}-link-repair-proposal.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const downloadRepairAudit = (edition: ScientistDatasetEdition) => {
    if (!edition.lastLinkRepairAudit) return;
    const blob = new Blob([JSON.stringify(edition.lastLinkRepairAudit, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${edition.id}-link-repair-audit.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyApprovedLinks = async (edition: ScientistDatasetEdition) => {
    const proposal = repairProposals[edition.id];
    if (!proposal || repairApplyInProgressRef.current) return;

    repairApplyInProgressRef.current = true;
    setApplyingRepairId(edition.id);
    try {
      const applyResult = await datasetRepository.applyApprovedEditionComponentLinks(edition, proposal);
      let auditResult: ScientistDatasetEdition;
      try {
        auditResult = await datasetRepository.auditEditionIntegrity(edition);
      } catch (error: any) {
        auditResult = {
          ...edition,
          integrityStatus: "Failed",
          integrityAuditedAt: new Date().toISOString(),
          integrityUnknownComponents: [`Post-repair audit failed: ${error?.message || "unknown error"}`],
          linkedComponentSummary: applyResult.appliedLinks.map(link => ({
            componentType: link.componentType,
            importSessionId: link.importSessionId,
            persistedRecordCount: link.persistedRecordCount ?? 0,
            expectedRecordCount: link.expectedRecordCount ?? 0,
            linkStatus: "authoritative" as const,
          })),
        };
      }

      const integrityFailures = [
        ...(auditResult.integrityMissingComponents || []),
        ...(auditResult.integrityAmbiguousComponents || []),
        ...(auditResult.integrityUnknownComponents || []),
      ];
      const persistedEdition: ScientistDatasetEdition = {
        ...auditResult,
        integrityStatus: auditResult.integrityStatus === "Passed" ? "Passed" : "Failed",
        lastLinkRepairAudit: {
          editionId: edition.id,
          timestamp: applyResult.appliedAt,
          previousLinks: applyResult.previousLinks,
          appliedLinks: applyResult.appliedLinks.map(link => ({
            componentType: link.componentType,
            importSessionId: link.importSessionId,
            persistedRecordCount: link.persistedRecordCount ?? 0,
            expectedRecordCount: link.expectedRecordCount ?? 0,
            linkStatus: "authoritative" as const,
          })),
          transactionResult: "Committed",
          integrityOutcome: auditResult.integrityStatus === "Passed" ? "Passed" : "Failed",
          integrityFailures,
        },
        updatedAt: new Date().toISOString(),
      };

      await datasetRepository.saveEdition(persistedEdition);
      setRepairProposals(current => ({
        ...current,
        [edition.id]: applyResult.refreshedProposal,
      }));
      await loadEditions(true);
      setAuditedEditionIds(current => ({ ...current, [edition.id]: true }));
      if (persistedEdition.integrityStatus === "Passed") {
        toast.success("Seven authoritative links applied and the integrity audit passed. Activation remains manual.");
      } else {
        toast.error(`Links were applied, but integrity failed: ${integrityFailures.join("; ") || "unknown component failure"}`);
      }
    } catch (error: any) {
      console.error("Failed to apply authoritative edition links:", error);
      toast.error(error?.message || "No links were applied.");
    } finally {
      repairApplyInProgressRef.current = false;
      setApplyingRepairId(null);
      setConfirmingRepairEditionId(null);
    }
  };

  const handleDeleteEdition = async (id: string) => {
    const edition = editions.find(e => e.id === id);
    if (!edition) return;

    if (edition.status === "active") {
      const msg = "WARNING: You are deleting the Active Current Edition!\n\n" +
                  "Research Intelligence calculations and profiles matching this edition will become unavailable to all users.\n\n" +
                  "Are you sure you want to proceed and have no active edition?";
      if (!window.confirm(msg)) {
        return;
      }
    } else {
      if (!window.confirm("Are you absolutely sure you want to permanently delete this edition and all of its imported records? This cannot be undone.")) {
        return;
      }
    }

    try {
      await datasetRepository.deleteEdition(id);
      toast.success("Edition deleted successfully.");
      loadEditions();
    } catch (e) {
      toast.error("Failed to delete edition.");
    }
  };

  const handleApproveMatch = async (match: ScholarDatasetMatch) => {
    try {
      const updated: ScholarDatasetMatch = {
        ...match,
        reviewStatus: "confirmed",
        confirmedByAdmin: true,
        publicVisibility: true,
        confirmedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await datasetRepository.saveMatch(updated);
      toast.success("Match approved successfully!");
      loadMatches();
    } catch (e) {
      toast.error("Failed to approve match.");
    }
  };

  const handleRejectMatch = async (match: ScholarDatasetMatch) => {
    try {
      const updated: ScholarDatasetMatch = {
        ...match,
        reviewStatus: "rejected",
        confirmedByAdmin: false,
        updatedAt: new Date().toISOString()
      };
      await datasetRepository.saveMatch(updated);
      toast.success("Match rejected.");
      loadMatches();
    } catch (e) {
      toast.error("Failed to reject match.");
    }
  };

  const getPreviewVal = (row: any, keys: string[]) => {
    for (const k of keys) {
      if (row[k] !== undefined && row[k] !== null) return row[k];
      const lowerK = k.toLowerCase();
      const matchedKey = Object.keys(row).find(rk => rk.toLowerCase() === lowerK);
      if (matchedKey) return row[matchedKey];
    }
    return "";
  };

  const formatSize = (bytes: number) => {
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  };

  function canActivateEdition(edition: ScientistDatasetEdition) {
    const legacyFilesExist = !!(
      edition.careerFileName &&
      edition.singleYearFileName &&
      edition.careerThresholdFileName &&
      edition.singleYearThresholdFileName &&
      edition.careerMaxLogFileName &&
      edition.singleYearMaxLogFileName &&
      edition.faqFileName
    );
    const authoritativeSummaryComplete = edition.linkedComponentSummary?.length === 7 &&
      edition.linkedComponentSummary.every(component =>
        component.linkStatus === "authoritative" &&
        component.persistedRecordCount === component.expectedRecordCount
      );
    const countsPass = edition.careerPersistedRows === 230333 &&
      edition.singleYearPersistedRows === 236313 &&
      edition.careerThresholdRows === 176 &&
      edition.singleYearThresholdRows === 176 &&
      edition.careerMaxLogRows === 1 &&
      edition.singleYearMaxLogRows === 1;
    const noAmbiguity = (edition.integrityAmbiguousComponents?.length ?? 0) === 0;
    const noUnknownEvidence = (edition.integrityUnknownComponents?.length ?? 0) === 0;

    return auditedEditionIds[edition.id] === true &&
      edition.status !== "failed" &&
      edition.integrityStatus === "Passed" &&
      (legacyFilesExist || authoritativeSummaryComplete) &&
      countsPass &&
      noAmbiguity &&
      noUnknownEvidence &&
      !!edition.methodologyDocumentPresent &&
      !!edition.methodologyChecksum;
  }

  const componentLabel = (componentType: string) => ({
    careerAuthor: "Career Author",
    singleYearAuthor: "Single-Year Author",
    careerThresholds: "Career Thresholds",
    singleYearThresholds: "Single-Year Thresholds",
    careerMaxLog: "Career Max-Log",
    singleYearMaxLog: "Single-Year Max-Log",
    methodologyDocument: "Methodology FAQ",
  }[componentType] || componentType);

  const proposalIsSafeToApply = (proposal: EditionLinkRepairProposal) =>
    proposal.components.length === 7 && proposal.components.every(component =>
      component.status === "Safe candidate" &&
      component.confidence === "High" &&
      !!component.proposedImportSessionId &&
      component.persistedRecordCount === component.expectedRecordCount
    );

  const confirmationEdition = editions.find(edition => edition.id === confirmingRepairEditionId) || null;
  const confirmationProposal = confirmingRepairEditionId
    ? repairProposals[confirmingRepairEditionId] || null
    : null;


  const isAnyValidationInProgress = Object.values(slots).some(s => 
    ['Waiting for validation', 'Reading workbook', 'Mapping columns', 'Validating records'].includes(s.status)
  );
  const pageLocked = isAnyValidationInProgress || importing;

  const requiredSlots = ["career", "single_year", "career_threshold", "single_threshold", "career_maxlog", "single_maxlog", "faq"];
  const readySlotsCount = requiredSlots.filter(key => {
    const s = slots[key];
    return s && s.validation && s.validation.importSessionId && 
      (s.status === 'Ready to import' || s.status === 'Valid with warnings');
  }).length;
  const allRequiredReady = readySlotsCount === requiredSlots.length;

  return (
    <>
      <Dialog
        open={!!confirmationEdition && !!confirmationProposal}
        onOpenChange={open => {
          if (!open && !repairApplyInProgressRef.current) setConfirmingRepairEditionId(null);
        }}
      >
        <DialogContent className="sm:max-w-6xl max-h-[90vh] overflow-y-auto" showCloseButton={applyingRepairId === null}>
          <DialogHeader>
            <DialogTitle>Apply Approved Edition Links</DialogTitle>
            <DialogDescription>
              This action will link the existing imported sessions to Edition 2025. It will not modify or delete the underlying dataset records.
            </DialogDescription>
          </DialogHeader>

          {confirmationProposal && (
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full min-w-[1050px] text-[11px]">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-2 py-2 text-left">componentType</th>
                    <th className="px-2 py-2 text-left">importSessionId</th>
                    <th className="px-2 py-2 text-left">normalizedDatasetType</th>
                    <th className="px-2 py-2 text-right">persistedRecordCount</th>
                    <th className="px-2 py-2 text-right">expectedRecordCount</th>
                    <th className="px-2 py-2 text-left">sourceFilename</th>
                    <th className="px-2 py-2 text-left">confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {confirmationProposal.components.map(component => (
                    <tr key={component.componentType}>
                      <td className="px-2 py-2 font-semibold">{component.componentType}</td>
                      <td className="px-2 py-2 font-mono">{component.proposedImportSessionId || "—"}</td>
                      <td className="px-2 py-2">{component.normalizedDatasetType || "Document"}</td>
                      <td className="px-2 py-2 text-right">{component.persistedRecordCount?.toLocaleString() ?? "Unknown"}</td>
                      <td className="px-2 py-2 text-right">{component.expectedRecordCount?.toLocaleString() ?? "Unknown"}</td>
                      <td className="px-2 py-2 max-w-[180px] truncate" title={component.sourceFilename}>{component.sourceFilename || "Unavailable"}</td>
                      <td className="px-2 py-2">{component.confidence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              disabled={applyingRepairId !== null}
              onClick={() => setConfirmingRepairEditionId(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={
                !confirmationEdition ||
                !confirmationProposal ||
                !proposalIsSafeToApply(confirmationProposal) ||
                applyingRepairId !== null
              }
              onClick={() => confirmationEdition && handleApplyApprovedLinks(confirmationEdition)}
            >
              {applyingRepairId ? (
                <><Loader2 className="h-4 w-4 animate-spin mr-1" />Applying Seven Links...</>
              ) : (
                "Apply Seven Links"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Scoped CSS Style Tag */}
      <style>{`
        .dataset-centre-page {
          font-size: 14px;
          padding-inline: clamp(14px, 3vw, 36px) !important;
          box-sizing: border-box !important;
          width: 100% !important;
          margin-inline: auto !important;
        }
        .dataset-centre-page h1 {
          font-size: 25px !important;
          color: #0f172a !important; /* deep navy/slate-950 */
        }
        .dataset-centre-page h3 {
          font-size: 13px !important;
          color: #0f172a !important; /* slate-900 */
        }
        .dataset-centre-page p,
        .dataset-centre-page span,
        .dataset-centre-page td,
        .dataset-centre-page th {
          font-size: 11px !important;
          color: #334155 !important; /* slate-700 */
        }
        .dataset-centre-page label {
          font-size: 11px !important;
        }
        .dataset-centre-page .text-slate-500,
        .dataset-centre-page .text-slate-400 {
          color: #475569 !important; /* slate-600 */
        }
        .dataset-centre-page .text-xs {
          font-size: 13px !important;
        }
        .dataset-centre-page .text-sm {
          font-size: 15px !important;
        }
        .dataset-centre-page .text-\[10px\] {
          font-size: 11px !important;
        }
        .dataset-centre-page .text-\[9px\] {
          font-size: 10px !important;
        }
        .dataset-centre-page button,
        .dataset-centre-page select,
        .dataset-centre-page input {
          font-size: 11px !important;
        }
        .dataset-centre-page button {
          height: 40px !important;
          padding: 0 16px !important;
          border-radius: 8px !important;
        }
        .dataset-centre-page button.h-7 {
          height: 34px !important;
          padding: 0 12px !important;
        }
        .dataset-centre-page button.h-6 {
          height: 30px !important;
          padding: 0 10px !important;
        }
        .dataset-centre-page .badge,
        .dataset-centre-page [role="status"] {
          font-size: 10px !important;
        }
        
        /* Glass card styling */
        .dataset-glass-card {
          background: rgba(255, 255, 255, 0.78) !important;
          border: 1px solid rgba(148, 163, 184, 0.24) !important;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.05) !important;
          backdrop-filter: blur(8px) !important;
          border-radius: 16px !important;
          padding: 20px !important;
          display: flex !important;
          flex-direction: column !important;
          justify-content: space-between !important;
          min-height: 140px !important;
          transition: all 0.2s ease-in-out !important;
        }
        
        .dataset-grid {
          display: grid !important;
          grid-template-columns: repeat(1, minmax(0, 1fr)) !important;
          gap: 16px !important;
          align-items: start !important;
        }
        
        @media (min-width: 1100px) {
          .dataset-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: 20px !important;
          }
          .faq-span-all {
            grid-column: 1 / -1 !important;
          }
        }
        

        
        .dataset-rose-btn {
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          font-weight: 700 !important;
          font-size: 10px !important;
          height: 34px !important;
          padding: 0 14px !important;
          border-radius: 8px !important;
          color: #ffffff !important;
          background-color: #e11d48 !important;
          cursor: pointer !important;
          transition: all 0.2s ease-in-out !important;
        }
        .dataset-rose-btn:hover {
          background-color: #be123c !important;
        }
      `}</style>

      <div className="dataset-centre-page space-y-6 max-w-5xl select-none w-full">
        <div className="flex justify-between items-start gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-800 flex items-center gap-2">
              <Database className="h-6 w-6 text-blue-600 shrink-0" />
              Science-Wide Author Citation Indicators Dataset Centre
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Manage annual datasets, threshold files, and verify matched researcher profiles.
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200">
          <button
            onClick={() => setActiveTab('upload')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === 'upload'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Upload className="h-4 w-4" />
            Upload Dataset Edition
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === 'history'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <History className="h-4 w-4" />
            Imported Editions ({editions.length})
          </button>
          <button
            onClick={() => setActiveTab('matches')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === 'matches'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Users className="h-4 w-4" />
            Review Matches ({matches.length})
          </button>
        </div>

      {/* Upload View */}
      {activeTab === 'upload' && (
        <div className="space-y-6 w-full">
          {/* Active progress bar if importing */}
          {importing && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-white space-y-4 shadow-sm w-full">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-500 shrink-0" />
                  Importing Dataset Edition
                </h3>
                <Button
                  onClick={cancelImport}
                  className="h-7 text-[9px] bg-rose-600 hover:bg-rose-700 text-white rounded-md px-3.5 border-none font-bold"
                >
                  Cancel Import
                </Button>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold">
                  <span>{importProgress}%</span>
                  <span className="text-slate-400 truncate max-w-[300px]">{importMessage}</span>
                </div>
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-blue-600 h-full transition-all duration-300"
                    style={{ width: `${importProgress}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 2. Dataset Edition Metadata */}
          <div className="bg-white border rounded-xl p-5 shadow-xs space-y-4 w-full">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide border-b pb-2">
              Dataset Edition Metadata
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Edition Year</label>
                <Input
                  type="number"
                  value={editionYear}
                  onChange={(e) => setEditionYear(Number(e.target.value))}
                  className="h-9 text-xs rounded-lg w-full"
                  disabled={importing}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Citation End Year</label>
                <Input
                  type="number"
                  value={citationEndYear}
                  onChange={(e) => setCitationEndYear(Number(e.target.value))}
                  className="h-9 text-xs rounded-lg w-full"
                  disabled={importing}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Dataset DOI</label>
                <Input
                  type="text"
                  value={datasetDoi}
                  onChange={(e) => setDatasetDoi(e.target.value)}
                  className="h-9 text-xs rounded-lg w-full"
                  disabled={importing}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Repository Version</label>
                <Input
                  type="text"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="h-9 text-xs rounded-lg w-full"
                  disabled={importing}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Snapshot Date</label>
                <Input
                  type="date"
                  value={snapshotDate}
                  onChange={(e) => setSnapshotDate(e.target.value)}
                  className="h-9 text-xs rounded-lg w-full"
                  disabled={importing}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Source Organisation</label>
                <Input
                  type="text"
                  value={sourceOrg}
                  onChange={(e) => setSourceOrg(e.target.value)}
                  className="h-9 text-xs rounded-lg w-full"
                  disabled={importing}
                />
              </div>
            </div>
          </div>

          {/* 3. Large-file Information Notice (rendered once above grid) */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-slate-600 flex items-start gap-2.5 text-xs leading-normal w-full">
            <Info className="h-4.5 w-4.5 text-slate-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-slate-700">Dataset Validation & Background Import Guide:</p>
              <p className="text-[11px] text-slate-500 leading-normal">
                Large author files (Table 1) will automatically be parsed off-thread and stream-persisted directly into IndexedDB local development storage. Max-log datasets require only one data row inside sheet "Maxvalues". FAQ files validate by extension (.docx or .pdf) and size without spreadsheet parsing.
              </p>
            </div>
          </div>

          {/* 4. Two-Column Upload-Card Grid */}
          <div className="dataset-grid w-full">
            {[
              { label: "Career-Long Author Dataset", slot: "career" },
              { label: "Single-Year Author Dataset", slot: "single_year" },
              { label: "Career Field & Subfield Thresholds", slot: "career_threshold" },
              { label: "Single-Year Field & Subfield Thresholds", slot: "single_threshold" },
              { label: "Career Max-Log Values", slot: "career_maxlog" },
              { label: "Single-Year Max-Log Values", slot: "single_maxlog" },
              { label: "FAQ / Methodology Document", slot: "faq" }
            ].map((slotInfo, index) => {
              const state = slots[slotInfo.slot];
              const isInProgress = ['Waiting for validation', 'Reading workbook', 'Mapping columns', 'Validating records'].includes(state.status);
              const isFileSelectionDisabled = pageLocked;
              const isAuthorSlot = ["career", "single_year"].includes(slotInfo.slot);
              const acceptTypes = isAuthorSlot 
                ? ".csv,.xlsx,.xls" 
                : (slotInfo.slot === "faq" ? ".docx,.pdf" : ".xlsx,.xls,.csv");
              
              const isExcel = state.file && (state.file.name.toLowerCase().endsWith(".xlsx") || state.file.name.toLowerCase().endsWith(".xls"));
              const showFallback = isAuthorSlot && isExcel && (state.status === 'Validation failed' || (state.validation && state.validation.totalRows === 0));

              return (
                <div key={index} className={`dataset-glass-card ${slotInfo.slot === 'faq' ? 'faq-span-all' : ''}`}>
                  {/* Top Row: label, format, status */}
                  <div className="flex items-start justify-between gap-2 border-b pb-2 w-full">
                    <span className="text-[12px] font-bold text-slate-800 tracking-tight leading-tight">{slotInfo.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {state.file && (
                        <Badge className="text-[8px] font-semibold bg-slate-100 border border-slate-200 text-slate-700 uppercase px-1.5 h-4.5 flex items-center justify-center rounded">
                          {state.file.name.split('.').pop()?.toUpperCase()}
                        </Badge>
                      )}
                      <Badge
                        className={`text-[9px] font-bold border h-4.5 flex items-center justify-center px-1.5 rounded ${
                          state.status === 'Ready to import'
                            ? 'bg-emerald-50 border-emerald-100 text-emerald-700'
                            : state.status === 'Valid with warnings'
                            ? 'bg-amber-50 border-amber-100 text-amber-700'
                            : state.status === 'Validation failed'
                            ? 'bg-rose-50 border-rose-100 text-rose-700'
                            : state.status === 'Selected'
                            ? 'bg-blue-50 border-blue-100 text-blue-700'
                            : state.status === 'Empty'
                            ? 'bg-slate-50 border-slate-200 text-slate-500'
                            : 'bg-blue-50 border-blue-100 text-blue-700 animate-pulse'
                        }`}
                      >
                        {state.status === 'Validation failed' && state.errorMessage?.includes("session is missing") ? "Validation required" : state.status}
                      </Badge>
                    </div>
                  </div>

                  {/* Second Row: selected file info / recommendations */}
                  <div className="py-3 flex-grow w-full">
                    {state.file ? (
                      <div className="text-[11px] text-slate-600 font-medium flex items-center gap-1.5 bg-slate-50/50 border border-slate-200 p-2 rounded-lg">
                        <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                        <span className="truncate flex-grow max-w-[220px]" title={state.file.name}>{state.file.name}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">({formatSize(state.file.size)})</span>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="text-[11px] text-slate-400 italic">No file selected.</div>
                        {isAuthorSlot && (
                          <p className="text-[10px] text-blue-600 font-semibold leading-relaxed">
                            Recommended: CSV UTF-8 exported from the workbook's Data worksheet.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Progress Bars / Fallback Panels */}
                  {state.file && (
                    <div className="w-full mt-2 space-y-2">
                      {isInProgress && (
                        <div className="space-y-1">
                          <div className="flex justify-between text-[9px] text-slate-400 font-bold">
                            <span>{state.progress || 0}%</span>
                            <span className="truncate max-w-[150px]">{state.message}</span>
                          </div>
                          <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                            <div
                              className="bg-blue-600 h-full transition-all duration-300"
                              style={{ width: `${state.progress || 0}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {state.csvProgress && isInProgress && (
                        <div className="bg-slate-900 border border-slate-800 rounded-lg p-2 text-slate-300 text-[9px] space-y-1 font-mono">
                          <div className="flex justify-between">
                            <span>Bytes Processed:</span>
                            <span>{state.csvProgress.bytesProcessed.toLocaleString()} / {state.csvProgress.fileSize.toLocaleString()} B</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Rows Processed:</span>
                            <span className="text-blue-400">{state.csvProgress.rowsProcessed.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Valid Rows:</span>
                            <span className="text-emerald-400">{state.csvProgress.validRows.toLocaleString()}</span>
                          </div>
                        </div>
                      )}

                      {showFallback ? (
                        <div className="bg-rose-50 border border-rose-150 rounded-xl p-3 text-rose-800 space-y-2 w-full">
                          <p className="font-bold flex items-center gap-1 text-[11px]">
                            <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                            Large XLSX processing was unsuccessful
                          </p>
                          <p className="text-[10px] leading-relaxed text-rose-700">
                            This workbook contains a very large Data worksheet. For reliable importing:
                          </p>
                          <ol className="list-decimal pl-4 text-[10px] space-y-1 text-rose-650 font-semibold">
                            <li>Open the workbook.</li>
                            <li>Select the Data worksheet.</li>
                            <li>Save it as CSV UTF-8.</li>
                            <li>Upload the CSV file into this same slot.</li>
                          </ol>
                          <div className="flex gap-2 pt-1">
                            <label className="dataset-rose-btn" style={{ color: '#ffffff' }}>
                              <input
                                type="file"
                                accept=".csv"
                                onChange={(e) => handleFileChange(e, slotInfo.slot)}
                                className="hidden"
                              />
                              Choose CSV File
                            </label>
                            <Button
                              variant="outline"
                              onClick={() => updateSlotState(slotInfo.slot, null)}
                              className="h-7 text-[10px] border-rose-200 text-rose-700 hover:bg-rose-100/50 rounded-lg px-3"
                            >
                              Clear Selection
                            </Button>
                          </div>
                        </div>
                      ) : (
                        state.status === 'Validation failed' && (
                          <div className="bg-rose-50/50 border border-rose-100 rounded-lg p-2.5 text-xs text-rose-850 space-y-1 w-full">
                            <p className="font-bold flex items-center gap-1">
                              <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                              {state.errorMessage?.includes("Unable to parse") ? "Parsing failed" : "File validation failed."}
                            </p>
                            <p className="text-[10px] text-rose-600 leading-normal">Error: {state.errorMessage || "Unknown validation error"}</p>
                            <div className="flex gap-2 mt-1.5">
                              <Button
                                size="sm"
                                onClick={() => validateFile(slotInfo.slot)}
                                className="h-6 text-[9px] bg-rose-600 hover:bg-rose-700 text-white rounded-md border-none px-2"
                              >
                                Try Again
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => updateSlotState(slotInfo.slot, null)}
                                className="h-6 text-[9px] border-rose-200 text-rose-700 hover:bg-rose-100/50 rounded-md px-2"
                              >
                                Clear File
                              </Button>
                            </div>
                          </div>
                        )
                      )}

                      {state.validation && !showFallback && (
                        <div className="space-y-2 text-[10px] text-slate-500 w-full pt-1.5 border-t">
                          {state.validation.scaleWarning && (
                            <div className="bg-amber-50 border border-amber-100 rounded-lg p-2 text-amber-700 text-[10px] leading-relaxed flex items-start gap-1">
                              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                              <span>{state.validation.scaleWarning}</span>
                            </div>
                          )}

                          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                            <div>Total Rows: <span className="font-semibold text-slate-700">{state.validation.totalRows.toLocaleString()}</span></div>
                            {state.validation.fileType !== 'faq' && (
                              <>
                                <div>Valid Rows: <span className="font-semibold text-slate-700">{state.validation.validRows.toLocaleString()}</span></div>
                                <div>Malformed: <span className="font-semibold text-slate-700">{state.validation.malformedRows.toLocaleString()}</span></div>
                                <div>Duplicates: <span className="font-semibold text-slate-700">{state.validation.duplicateRows.toLocaleString()}</span></div>
                                <div className="col-span-2 mt-1">Worksheet: <span className="font-bold text-blue-605">{state.validation.selectedSheetName}</span></div>
                                <div className="col-span-2 truncate">Headers: <span className="font-semibold text-slate-650">{state.validation.detectedColumns.join(", ")}</span></div>
                              </>
                            )}
                            {state.validation.fileType === 'faq' && (
                              <>
                                <div className="col-span-2 text-slate-500">Checksum: <span className="font-mono text-[9px] text-slate-700">{state.validation.checksum}</span></div>
                                <div className="col-span-2 text-slate-500">Valid Date: <span className="font-semibold text-slate-700">{new Date(state.validation.selectedDate || "").toLocaleString()}</span></div>
                              </>
                            )}
                            {state.validation.missingRequiredHeaders && state.validation.missingRequiredHeaders.length > 0 && (
                              <div className="col-span-2 text-rose-650 font-bold">Missing required: {state.validation.missingRequiredHeaders.join(", ")}</div>
                            )}
                          </div>

                          {state.validation.sheetNames && state.validation.sheetNames.length > 1 && (
                            <div className="flex items-center gap-1.5 mt-2 bg-white p-1.5 rounded border border-slate-200/60 w-full">
                              <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider shrink-0">Data Worksheet:</label>
                              <select
                                value={state.validation.selectedSheetName}
                                onChange={(e) => handleSheetOverride(slotInfo.slot, e.target.value)}
                                className="text-[10px] font-semibold border rounded bg-slate-50 p-1 flex-1 cursor-pointer"
                                disabled={isInProgress || importing}
                              >
                                {state.validation.sheetNames.map(s => {
                                  const diag = state.validation?.sheetDiagnostics?.[s];
                                  const rowCountStr = diag ? ` (${diag.rowCount.toLocaleString()} rows${diag.qualified ? ', matches' : ', skips'})` : "";
                                  return (
                                    <option key={s} value={s}>{s}{rowCountStr}</option>
                                  );
                                })}
                              </select>
                            </div>
                          )}
                          
                          {state.validation.previewRecords && state.validation.previewRecords.length > 0 && (
                            <div className="mt-2.5 border-t pt-2 w-full">
                              <details className="group cursor-pointer">
                                <summary className="text-[10px] font-bold text-blue-600 hover:underline select-none">
                                  Show Preview (Limit: 3 rows)
                                </summary>
                                <div className="mt-2 overflow-x-auto border rounded-lg bg-white w-full">
                                  {state.validation.fileType === "max_log" ? (
                                    <table className="min-w-full divide-y divide-slate-100 text-[10px] text-slate-655">
                                      <thead className="bg-slate-50 font-bold text-slate-700">
                                        <tr>
                                          <th className="px-2.5 py-1.5 text-left">Metric</th>
                                          <th className="px-2.5 py-1.5 text-right">Value (All Citations)</th>
                                          <th className="px-2.5 py-1.5 text-right">Value (No Self-Citations)</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {state.validation.previewRecords.slice(0, 1).map((row: any, rIdx: number) => (
                                          <React.Fragment key={rIdx}>
                                            <tr className="hover:bg-slate-50">
                                              <td className="px-2.5 py-1.5 font-medium">Citations (nc)</td>
                                              <td className="px-2.5 py-1.5 text-right font-semibold">{getPreviewVal(row, ["nc9624", "nc2424", "nc"])}</td>
                                              <td className="px-2.5 py-1.5 text-right font-semibold">{getPreviewVal(row, ["nc9624 (ns)", "nc2424 (ns)", "ncns", "ncNoSelf"])}</td>
                                            </tr>
                                            <tr className="hover:bg-slate-50">
                                              <td className="px-2.5 py-1.5 font-medium">h-index (h)</td>
                                              <td className="px-2.5 py-1.5 text-right font-semibold">{getPreviewVal(row, ["h24", "h"])}</td>
                                              <td className="px-2.5 py-1.5 text-right font-semibold">{getPreviewVal(row, ["h24 (ns)", "hns", "hNoSelf"])}</td>
                                            </tr>
                                            <tr className="hover:bg-slate-50">
                                              <td className="px-2.5 py-1.5 font-medium">hm-index (hm)</td>
                                              <td className="px-2.5 py-1.5 text-right font-semibold">{getPreviewVal(row, ["hm24", "hm"])}</td>
                                              <td className="px-2.5 py-1.5 text-right font-semibold">{getPreviewVal(row, ["hm24 (ns)", "hmns", "hmNoSelf"])}</td>
                                            </tr>
                                          </React.Fragment>
                                        ))}
                                      </tbody>
                                    </table>
                                  ) : (
                                    <table className="min-w-full divide-y divide-slate-100 text-[10px] text-slate-655">
                                      <thead className="bg-slate-50 font-bold text-slate-700">
                                        <tr>
                                          <th className="px-2.5 py-1.5 text-left">Author / Domain</th>
                                          <th className="px-2.5 py-1.5 text-left">Institution / Field</th>
                                          <th className="px-2.5 py-1.5 text-left">Country / Subfield</th>
                                          <th className="px-2.5 py-1.5 text-right">Publications / Count</th>
                                          <th className="px-2.5 py-1.5 text-right">Rank / Threshold</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {state.validation.previewRecords.slice(0, 3).map((row: any, rIdx: number) => (
                                          <tr key={rIdx} className="hover:bg-slate-50">
                                            <td className="px-2.5 py-1.5 font-medium text-slate-850">
                                              {getPreviewVal(row, ["authfull", "authFull", "AuthFull", "domain", "Domain"])}
                                            </td>
                                            <td className="px-2.5 py-1.5 truncate max-w-[120px]">
                                              {getPreviewVal(row, ["inst_name", "institutionName", "field", "Field", "sm-field"])}
                                            </td>
                                            <td className="px-2.5 py-1.5 uppercase">
                                              {getPreviewVal(row, ["cntry", "country", "subfield", "Subfield", "sm-subfield-1"])}
                                            </td>
                                            <td className="px-2.5 py-1.5 text-right">
                                              {getPreviewVal(row, ["np6024", "papersCount", "authorpopulation", "authorPopulation", "AuthCount"])}
                                            </td>
                                            <td className="px-2.5 py-1.5 text-right">
                                              {getPreviewVal(row, ["rank (ns)", "rankNoSelfCitations", "toplistselectionthreshold", "topListSelectionThreshold", "threshold"])}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              </details>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions area inside card footer if file exists */}
                  {state.file && (
                    <div className="flex items-center gap-2 pt-2 mt-auto border-t justify-end w-full">
                      {/* Cancel Validation Button */}
                      {isInProgress && (
                        <Button
                          variant="outline"
                          onClick={() => cancelValidation(slotInfo.slot)}
                          className="h-7 text-[10px] border-rose-200 text-rose-650 hover:bg-rose-50 rounded-lg px-2.5 font-bold"
                        >
                          Cancel
                        </Button>
                      )}

                       {/* Validate File Button */}
                      {state.status === 'Selected' && (
                        <Button
                          onClick={() => validateFile(slotInfo.slot)}
                          disabled={pageLocked}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] h-7 px-3 rounded-lg border-none"
                        >
                          Validate File
                        </Button>
                      )}

                      {/* Clear Button */}
                      {!isInProgress && !importing && (
                        <Button
                          variant="ghost"
                          onClick={async () => {
                            if (state.validation?.importSessionId) {
                              await cleanUpStaleSession(slotInfo.slot, state.validation.importSessionId);
                            }
                            updateSlotState(slotInfo.slot, null);
                          }}
                          className="h-7 text-[10px] font-bold text-slate-450 hover:text-slate-655"
                        >
                          Clear
                        </Button>
                      )}
                    </div>
                  )}

                  {/* Actions area inside card footer if empty */}
                  {!state.file && (
                    <div className="flex items-center gap-2 pt-2 mt-auto border-t justify-end w-full">
                      <label
                        htmlFor={`file-input-${slotInfo.slot}`}
                        className={
                          isFileSelectionDisabled
                            ? "inline-flex items-center justify-center font-semibold text-xs border border-[#CBD5E1] bg-[#E2E8F0] text-[#64748B] cursor-not-allowed opacity-100 rounded-[10px] h-[42px] px-5 select-none"
                            : "inline-flex items-center justify-center font-semibold text-xs bg-[#0B2A5B] text-white hover:bg-[#103B7A] active:bg-[#082247] cursor-pointer opacity-100 rounded-[10px] h-[42px] px-5 shadow-xs select-none transition-all duration-150 focus-within:ring-2 focus-within:ring-[#2563eb]/30"
                        }
                        style={{
                          color: isFileSelectionDisabled ? '#64748B' : '#ffffff',
                          backgroundColor: isFileSelectionDisabled ? '#E2E8F0' : '#0B2A5B',
                          border: isFileSelectionDisabled ? '1px solid #CBD5E1' : 'none',
                        }}
                      >
                        <input
                          id={`file-input-${slotInfo.slot}`}
                          type="file"
                          accept={acceptTypes}
                          onChange={(e) => handleFileChange(e, slotInfo.slot)}
                          className="hidden"
                          disabled={isFileSelectionDisabled}
                        />
                        <Upload
                          className="h-3.5 w-3.5 mr-1.5 shrink-0"
                          style={{ color: isFileSelectionDisabled ? '#64748B' : '#ffffff' }}
                        />
                        Select File
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 5. Edition Readiness Summary & 6. Save Action Area */}
          <div className="bg-slate-55 border border-slate-205 rounded-xl p-4 shadow-sm space-y-3 w-full mt-3">
            <div className="flex items-center gap-2 border-b pb-1.5 w-full">
              <ShieldCheck className="h-5 w-5 text-indigo-650 shrink-0" />
              <h3 className="text-[14px] font-bold text-slate-800 uppercase tracking-wide">
                Dataset Edition Readiness Status
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 text-[11px] w-full">
              {[
                { label: "Career-Long Author Dataset", slot: "career" },
                { label: "Single-Year Author Dataset", slot: "single_year" },
                { label: "Career Field & Subfield Thresholds", slot: "career_threshold" },
                { label: "Single-Year Field & Subfield Thresholds", slot: "single_threshold" },
                { label: "Career Max-Log Values", slot: "career_maxlog" },
                { label: "Single-Year Max-Log Values", slot: "single_maxlog" },
                { label: "FAQ / Methodology Document", slot: "faq" }
              ].map(item => {
                const s = slots[item.slot];
                const isReady = s && s.validation && s.validation.importSessionId && 
                  (s.status === 'Ready to import' || s.status === 'Valid with warnings');
                return (
                  <div key={item.slot} className="flex items-center justify-between p-1.5 rounded bg-white border border-slate-200">
                    <span className="font-semibold text-slate-700 truncate max-w-[160px]">{item.label}</span>
                    <span className={`font-bold ml-2 shrink-0 ${isReady ? "text-emerald-650" : "text-rose-650"}`}>
                      {isReady ? "Ready" : "Missing"}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="border-t pt-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 w-full">
              <div className="space-y-0.5">
                <div className="text-[13px] font-bold text-slate-800">
                  Files ready: <span className="text-indigo-650 font-bold">{readySlotsCount} of 7</span>
                </div>
                {!allRequiredReady && (
                  <p className="text-[11px] text-slate-500 italic">
                    Complete and validate all required dataset files before saving the edition.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    if (window.confirm("Are you sure you want to clear all slots and session caches?")) {
                      Object.keys(slots).forEach(async (key) => {
                        const s = slots[key];
                        if (s?.validation?.importSessionId) {
                          await cleanUpStaleSession(key, s.validation.importSessionId);
                        }
                      });
                      setSlots(initialSlotsState);
                      localStorage.removeItem("scholarivo_dataset_slots_metadata");
                      toast.info("All upload slots cleared.");
                    }
                  }}
                  className="h-10 text-xs font-bold rounded-lg border-slate-300"
                  disabled={importing}
                >
                  Clear All Slots
                </Button>
                <Button
                  onClick={handleSaveEdition}
                  disabled={!allRequiredReady || importing}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs h-10 px-5 rounded-lg border-none shrink-0 shadow-sm flex items-center gap-2"
                >
                  {importing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                      Saving Edition...
                    </>
                  ) : (
                    <>
                      <Database className="h-4 w-4" />
                      Save Dataset Edition
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* History View */}
      {activeTab === 'history' && (
        <div className="bg-white border rounded-xl p-5 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide border-b pb-2">
            Uploaded Science-wide Indicator Editions
          </h3>

          {editions.length === 0 ? (
            <p className="text-xs text-slate-400 p-4 text-center">
              No dataset editions have been uploaded yet. Go to the Upload tab to add the 2025 edition.
            </p>
          ) : (
            <div className="divide-y">
              {editions.map((ed) => (
                <div key={ed.id} className="py-4 first:pt-0 last:pb-0 flex flex-col gap-2">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-800">Edition Year: {ed.editionYear}</h4>
                        {ed.status === "active" ? (
                          <Badge className="bg-emerald-50 border-emerald-100 text-emerald-700 text-[9px] font-bold">
                            Active Current Edition
                          </Badge>
                        ) : ed.integrityStatus === "Passed" ? (
                          <Badge className="bg-emerald-50 border-emerald-100 text-emerald-700 text-[9px] font-bold">
                            Integrity Passed
                          </Badge>
                        ) : ed.integrityStatus === "Failed" || ed.status === "failed" ? (
                          <Badge className="bg-rose-50 border-rose-100 text-rose-700 text-[9px] font-bold">
                            Integrity Failed
                          </Badge>
                        ) : (
                          <Badge className="bg-slate-100 border-slate-200 text-slate-500 text-[9px] font-bold">
                            Archived Historical Edition
                          </Badge>
                        )}
                      </div>
                      
                      <p className="text-[11px] text-slate-400 max-w-lg">
                        DOI: {ed.datasetDoi} | End Year: {ed.citationEndYear} | Version: {ed.repositoryVersion}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Career Records: <span className="font-semibold text-slate-700">{(ed.careerPersistedRows ?? ed.careerRecordCount).toLocaleString()}</span> | Single-Year: <span className="font-semibold text-slate-700">{(ed.singleYearPersistedRows ?? ed.singleYearRecordCount).toLocaleString()}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={runningCheckId !== null}
                        onClick={async () => {
                          if (auditInProgressRef.current) return;
                          auditInProgressRef.current = true;
                          setRunningCheckId(ed.id);
                          try {
                            const auditResult = await datasetRepository.auditEditionIntegrity(ed);
                            const persistedAuditResult = {
                              ...auditResult,
                              updatedAt: new Date().toISOString(),
                            };
                            await datasetRepository.saveEdition(persistedAuditResult);
                            setEditions(current => current.map(item =>
                              item.id === ed.id ? persistedAuditResult : item
                            ));
                            setAuditedEditionIds(current => ({ ...current, [ed.id]: true }));
                            if (persistedAuditResult.integrityStatus === "Passed") {
                              toast.success("Integrity check passed.");
                            } else {
                              const failures = [
                                ...(persistedAuditResult.integrityMissingComponents || []),
                                ...(persistedAuditResult.integrityAmbiguousComponents || []),
                                ...(persistedAuditResult.integrityUnknownComponents || []),
                              ];
                              toast.error(`Integrity check failed: ${failures.join("; ") || "component count mismatch"}`);
                            }
                          } catch (e: any) {
                            toast.error("Integrity check failed: " + e.message);
                          } finally {
                            auditInProgressRef.current = false;
                            setRunningCheckId(null);
                          }
                        }}
                        className="h-8 text-[10px] font-bold rounded-lg border-slate-200"
                      >
                        {runningCheckId === ed.id ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin mr-1 shrink-0" />
                            Checking...
                          </>
                        ) : (
                          "Run Integrity Check"
                        )}
                      </Button>

                      {isSuperAdmin && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={runningRepairPreviewId !== null || runningCheckId !== null}
                          onClick={() => handlePreviewLinkRepair(ed)}
                          className="h-8 text-[10px] font-bold rounded-lg border-indigo-200 text-indigo-700"
                        >
                          {runningRepairPreviewId === ed.id ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin mr-1 shrink-0" />
                              Discovering...
                            </>
                          ) : (
                            "Preview Link Repair"
                          )}
                        </Button>
                      )}
                      
                      {ed.status !== "active" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleSetActive(ed)}
                          disabled={!canActivateEdition(ed) || runningCheckId !== null}
                          title={!canActivateEdition(ed) ? "This edition cannot be activated until all required components pass integrity verification." : undefined}
                          className="h-8 text-[10px] font-bold rounded-lg border-slate-200"
                        >
                          Set Active Current
                        </Button>
                      )}
                      
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDeleteEdition(ed.id)}
                        className="h-8 text-[10px] font-bold rounded-lg border-rose-100 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                        Delete
                      </Button>
                    </div>
                  </div>

                  {ed.status !== "active" && !canActivateEdition(ed) && (
                    <p className="text-[10px] font-medium text-amber-700">
                      This edition cannot be activated until all required components pass integrity verification.
                    </p>
                  )}

                  {repairProposals[ed.id] && (
                    <div className="mt-2 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h5 className="text-xs font-bold text-slate-800">Dry-Run Edition Link Repair Proposal</h5>
                          <p className="text-[10px] text-slate-500">
                            Schema v{repairProposals[ed.id].databaseVersion} · {repairProposals[ed.id].existingAuthoritativeLinkCount} existing authoritative links · no changes applied
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {isSuperAdmin && (
                            <Button
                              size="sm"
                              disabled={
                                !!ed.lastLinkRepairAudit ||
                                !proposalIsSafeToApply(repairProposals[ed.id]) ||
                                applyingRepairId !== null ||
                                runningCheckId !== null
                              }
                              onClick={() => setConfirmingRepairEditionId(ed.id)}
                              className="h-8 text-[10px] font-bold rounded-lg"
                            >
                              {ed.lastLinkRepairAudit ? "Links Applied" : "Apply Approved Links"}
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => downloadRepairProposal(repairProposals[ed.id])}
                            className="h-8 text-[10px] font-bold rounded-lg border-indigo-200 bg-white"
                          >
                            Download Repair Proposal JSON
                          </Button>
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                        <table className="w-full min-w-[1080px] text-[10px]">
                          <thead className="bg-slate-50 text-slate-600">
                            <tr>
                              <th className="px-2 py-2 text-left">Component</th>
                              <th className="px-2 py-2 text-left">Proposed session</th>
                              <th className="px-2 py-2 text-right">Persisted</th>
                              <th className="px-2 py-2 text-right">Expected</th>
                              <th className="px-2 py-2 text-left">Dataset type</th>
                              <th className="px-2 py-2 text-left">Source file</th>
                              <th className="px-2 py-2 text-left">Checksum</th>
                              <th className="px-2 py-2 text-left">Confidence</th>
                              <th className="px-2 py-2 text-left">Reason selected</th>
                              <th className="px-2 py-2 text-right">Alternatives</th>
                              <th className="px-2 py-2 text-left">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {repairProposals[ed.id].components.map(component => (
                              <tr key={component.componentType}>
                                <td className="px-2 py-2 font-semibold text-slate-700">{componentLabel(component.componentType)}</td>
                                <td className="px-2 py-2 font-mono text-slate-600">{component.proposedImportSessionId || "—"}</td>
                                <td className="px-2 py-2 text-right">{component.persistedRecordCount?.toLocaleString() ?? "Unknown"}</td>
                                <td className="px-2 py-2 text-right">{component.expectedRecordCount?.toLocaleString() ?? "Unknown"}</td>
                                <td className="px-2 py-2">{component.expectedDatasetType || "Document"}</td>
                                <td className="px-2 py-2 max-w-[150px] truncate" title={component.sourceFilename}>{component.sourceFilename || "Unavailable"}</td>
                                <td className="px-2 py-2">{component.checksumAvailable ? "Available" : "Unavailable"}</td>
                                <td className="px-2 py-2">{component.confidence}</td>
                                <td className="px-2 py-2 max-w-[260px]">{component.reasonSelected}</td>
                                <td className="px-2 py-2 text-right">{component.alternativeCandidateCount}</td>
                                <td className="px-2 py-2 font-semibold">{component.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[10px] text-slate-600">
                        <div><span className="font-semibold">Legacy component types:</span> {repairProposals[ed.id].legacyComponentTypeValues.join(", ") || "None detected"}</div>
                        <div><span className="font-semibold">Legacy dataset types:</span> {repairProposals[ed.id].legacyDatasetTypeValues.join(", ") || "None detected"}</div>
                      </div>
                    </div>
                  )}

                  {ed.lastLinkRepairAudit && (
                    <div className="mt-2 rounded-lg border border-emerald-100 bg-emerald-50/40 p-3 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h5 className="text-xs font-bold text-slate-800">Edition Link Repair Audit</h5>
                          <p className="text-[10px] text-slate-500">
                            {ed.lastLinkRepairAudit.timestamp} · transaction {ed.lastLinkRepairAudit.transactionResult} · integrity {ed.lastLinkRepairAudit.integrityOutcome}
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => downloadRepairAudit(ed)}
                          className="h-8 text-[10px] font-bold rounded-lg border-emerald-200 bg-white"
                        >
                          Download Repair Audit JSON
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[10px] text-slate-600">
                        {ed.lastLinkRepairAudit.appliedLinks.map(link => (
                          <div key={link.componentType}>
                            <span className="font-semibold">{componentLabel(link.componentType)}:</span>{" "}
                            <span className="font-mono">{link.importSessionId}</span>{" "}
                            ({link.persistedRecordCount.toLocaleString()} / {link.expectedRecordCount.toLocaleString()})
                            <div className="text-slate-500">
                              Previous: {(() => {
                                const previous = ed.lastLinkRepairAudit?.previousLinks.find(item =>
                                  item.componentType === link.componentType
                                )?.link;
                                return previous
                                  ? `${previous.linkStatus} → ${previous.importSessionId}`
                                  : "No link";
                              })()}
                            </div>
                          </div>
                        ))}
                      </div>
                      {ed.lastLinkRepairAudit.integrityFailures.length > 0 && (
                        <p className="text-[10px] font-semibold text-rose-700">
                          Failures: {ed.lastLinkRepairAudit.integrityFailures.join("; ")}
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    onClick={() => setExpandedEditionId(expandedEditionId === ed.id ? null : ed.id)}
                    className="text-[10px] text-indigo-600 hover:text-indigo-800 font-semibold underline mt-1 block text-left"
                  >
                    {expandedEditionId === ed.id ? "Hide Detailed Audit Logs" : "Show Detailed Audit Logs"}
                  </button>

                  {expandedEditionId === ed.id && (
                    <div className="mt-2 p-3 bg-slate-50 rounded-lg text-[11px] text-slate-600 grid grid-cols-1 md:grid-cols-2 gap-4 border border-slate-100">
                      <div className="space-y-1">
                        <h5 className="font-semibold text-slate-800 text-xs border-b pb-1">Career-Long Author Audit</h5>
                        <div>Source Rows: <span className="font-medium text-slate-700">{(ed.careerSourceRows ?? ed.careerRecordCount ?? 0).toLocaleString()}</span></div>
                        <div>Persisted Rows: <span className="font-medium text-slate-700">{(ed.careerPersistedRows ?? 0).toLocaleString()}</span></div>
                        {(!ed.careerPersistedRows || ed.careerPersistedRows === 0) && (
                          <div className="text-[10px] text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded my-1 w-fit">Component data missing or not linked</div>
                        )}
                        <div>Exact Duplicates: <span className="font-medium text-slate-700">{(ed.careerExactDuplicateRows ?? 0).toLocaleString()} (Informational)</span></div>
                        <div>Possible Same-Name: <span className="font-medium text-slate-700">{(ed.careerPossibleSameNameRows ?? 0).toLocaleString()} (Retained)</span></div>
                        <div>Unique Indexable Rows: <span className="font-medium text-slate-700">{ed.careerUniquePersistedRows === undefined ? "Unavailable" : Math.max(0, ed.careerUniquePersistedRows).toLocaleString()}</span></div>
                        <div>Persistence Batch Count: <span className="font-medium text-slate-700">{(ed.careerBatchCount ?? 0).toLocaleString()}</span></div>
                      </div>
                      <div className="space-y-1">
                        <h5 className="font-semibold text-slate-800 text-xs border-b pb-1">Single-Year Author Audit</h5>
                        <div>Source Rows: <span className="font-medium text-slate-700">{(ed.singleYearSourceRows ?? ed.singleYearRecordCount ?? 0).toLocaleString()}</span></div>
                        <div>Persisted Rows: <span className="font-medium text-slate-700">{(ed.singleYearPersistedRows ?? 0).toLocaleString()}</span></div>
                        {(!ed.singleYearPersistedRows || ed.singleYearPersistedRows === 0) && (
                          <div className="text-[10px] text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded my-1 w-fit">Component data missing or not linked</div>
                        )}
                        <div>Exact Duplicates: <span className="font-medium text-slate-700">{(ed.singleYearExactDuplicateRows ?? 0).toLocaleString()} (Informational)</span></div>
                        <div>Possible Same-Name: <span className="font-medium text-slate-700">{(ed.singleYearPossibleSameNameRows ?? 0).toLocaleString()} (Retained)</span></div>
                        <div>Unique Indexable Rows: <span className="font-medium text-slate-700">{ed.singleYearUniquePersistedRows === undefined ? "Unavailable" : Math.max(0, ed.singleYearUniquePersistedRows).toLocaleString()}</span></div>
                        <div>Persistence Batch Count: <span className="font-medium text-slate-700">{(ed.singleYearBatchCount ?? 0).toLocaleString()}</span></div>
                      </div>
                      <div className="space-y-1 md:col-span-2 border-t pt-2">
                        <h5 className="font-semibold text-slate-800 text-xs pb-1">Additional Components Verification</h5>
                        {(ed.integrityAmbiguousComponents?.length ?? 0) > 0 && (
                          <div className="text-[10px] text-amber-700 font-bold">
                            Ambiguous sessions: {ed.integrityAmbiguousComponents?.join(", ")}
                          </div>
                        )}
                        {(ed.integrityMissingComponents?.length ?? 0) > 0 && (
                          <div className="text-[10px] text-rose-600 font-bold">
                            Missing or unlinked: {ed.integrityMissingComponents?.join(", ")}
                          </div>
                        )}
                        {(ed.integrityUnknownComponents?.length ?? 0) > 0 && (
                          <div className="text-[10px] text-slate-600 font-bold">
                            Integrity evidence unavailable: {ed.integrityUnknownComponents?.join(", ")}
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <div>Career Thresholds: <span className="font-medium text-slate-700">{ed.careerThresholdRows ?? 0} / 176</span></div>
                          <div>Single-Year Thresholds: <span className="font-medium text-slate-700">{ed.singleYearThresholdRows ?? 0} / 176</span></div>
                          <div>Career Max-Log: <span className="font-medium text-slate-700">{ed.careerMaxLogRows ?? 0} / 1</span></div>
                          <div>Single-Year Max-Log: <span className="font-medium text-slate-700">{ed.singleYearMaxLogRows ?? 0} / 1</span></div>
                          <div className="col-span-2">Methodology FAQ: <span className="font-medium text-slate-700">{ed.methodologyDocumentPresent ? "Available" : "Missing"}</span> {ed.methodologyChecksum && `(Checksum: ${ed.methodologyChecksum})`}</div>
                        </div>
                        <div className="mt-2 text-[10px] text-slate-400">
                          Duplicate counts are informational and do not reduce persisted row totals. Possible same-name matches remain retained.
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Match Review View */}
      {activeTab === 'matches' && (
        <div className="bg-white border rounded-xl p-5 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide border-b pb-2">
            Scholar Dataset Match Review
          </h3>

          {matches.length === 0 ? (
            <p className="text-xs text-slate-400 p-4 text-center">
              No scholar matches have been requested or require manual review. Matches will list here once scholars search or link Scopus profiles.
            </p>
          ) : (
            <div className="divide-y">
              {matches.map((m) => (
                <div key={m.id} className="py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-slate-800">
                      Match for Scholar ID: {m.scholarId} (Edition: {m.editionId.replace("edition_", "")})
                    </p>
                    <p className="text-slate-400">
                      Confidence: <span className="font-semibold text-slate-700">{(m.matchConfidence * 100).toFixed(0)}%</span> | Method: {m.matchMethod}
                    </p>
                    <p className="text-slate-500">
                      Review Status: <span className="font-bold text-blue-600 uppercase text-[10px]">{m.reviewStatus}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {m.reviewStatus !== "confirmed" && (
                      <Button
                        size="sm"
                        onClick={() => handleApproveMatch(m)}
                        className="h-8 text-[10px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        Approve Match
                      </Button>
                    )}
                    {m.reviewStatus !== "rejected" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleRejectMatch(m)}
                        className="h-8 text-[10px] font-bold rounded-lg border-rose-100 text-rose-600 hover:bg-rose-50"
                      >
                        Reject Match
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  </>
);
}
