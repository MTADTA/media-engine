import { useEffect, useRef, useState } from "react";
import { STORAGE_KEY, restoreAnswers } from "@/lib/brand-profile";
import {
  INTAKE_KEY,
  emptyIntake,
  intakeFromProfile,
  restoreIntake,
  saveIntake,
  snapshot,
  auditIsCurrent,
  type Intake,
  type Asset,
} from "@/lib/intake/model";
import { validateUpload, prepareAsset } from "@/lib/intake/uploads";
import { clearMaterials, loadMaterials, removeMaterial, storeMaterial } from "@/lib/intake/storage";
import { runAudit, type Audit } from "@/lib/intake/audit";
export function useIntake() {
  const [data, setData] = useState<Intake>(emptyIntake);
  const [files, setFiles] = useState<Map<string, Blob>>(new Map());
  const [savedFiles, setSavedFiles] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [storageNote, setStorageNote] = useState("");
  const [fileNote, setFileNote] = useState("");
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [auditRecord, setAuditRecord] = useState<{ snapshot: string; result: Audit } | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const uploading = useRef(false);
  useEffect(() => {
    let active = true;
    async function load() {
      let restored: Intake | null = null;
      try {
        const raw = localStorage.getItem(INTAKE_KEY);
        restored = raw ? restoreIntake(raw) : null;
        if (raw && !restored)
          setStorageNote(
            "Saved intake could not be read. This session starts empty; re-add your materials.",
          );
        if (!restored) {
          const profile = localStorage.getItem(STORAGE_KEY);
          const answers = profile ? restoreAnswers(profile) : null;
          restored = answers ? intakeFromProfile(answers) : emptyIntake();
        }
      } catch {
        setStorageNote(
          "Browser form saving is unavailable. Answers stay in this tab only; export before leaving.",
        );
      }
      if (!active) return;
      setData(restored || emptyIntake());
      try {
        const loaded = await loadMaterials();
        if (active) {
          setFiles(loaded);
          setSavedFiles(new Set(loaded.keys()));
        }
      } catch {
        if (active)
          setFileNote(
            "Attachment storage is unavailable. Added files will stay in this session only; export before leaving.",
          );
      }
      if (active) setReady(true);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      if (!saveIntake(localStorage, data))
        setStorageNote(
          "Form saving failed (browser storage denied or full). Current answers remain in this tab; export before leaving.",
        );
    } catch {
      setStorageNote(
        "Form saving is unavailable. Current answers remain in this tab; export before leaving.",
      );
    }
  }, [data, ready]);
  function mutate(change: (prev: Intake) => Intake) {
    setData(change);
  }
  async function addFiles(chosen: File[], role: Asset["role"]) {
    if (uploading.current) return;
    uploading.current = true;
    setBusy(true);
    const errors: string[] = [];
    let total = data.assets.reduce((n, a) => n + a.bytes, 0);
    const occupied = data.assets.map((a) => a.archive_filename);
    const accepted: { asset: Asset; file: File }[] = [];
    for (const file of chosen) {
      if (data.assets.length + accepted.length >= 200) {
        errors.push("Keep at most 200 files in this intake.");
        break;
      }
      const problem = validateUpload(file, total, role !== "content");
      if (problem) {
        errors.push(`${file.name}: ${problem}`);
        continue;
      }
      try {
        const asset = await prepareAsset(file, role, occupied);
        occupied.push(asset.archive_filename);
        total += asset.bytes;
        accepted.push({ asset, file });
      } catch (e) {
        errors.push(
          `${file.name}: ${e instanceof Error ? e.message : "Could not read this file."}`,
        );
      }
    }
    setUploadErrors(errors);
    if (accepted.length) {
      setData((prev) => ({ ...prev, assets: [...prev.assets, ...accepted.map((v) => v.asset)] }));
      setFiles((prev) => {
        const next = new Map(prev);
        for (const v of accepted) next.set(v.asset.id, v.file);
        return next;
      });
      for (const v of accepted) {
        queue.current = queue.current
          .catch(() => {})
          .then(async () => {
            try {
              await storeMaterial(v.asset.id, v.file);
              setSavedFiles((prev) => new Set(prev).add(v.asset.id));
            } catch {
              setFileNote(
                "Some attachments could not be saved (quota or browser restriction). They remain available in this session; export before leaving.",
              );
            }
          });
      }
      await queue.current;
    }
    uploading.current = false;
    setBusy(false);
  }
  async function removeFile(id: string) {
    setData((prev) => ({ ...prev, assets: prev.assets.filter((a) => a.id !== id) }));
    setFiles((prev) => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
    setSavedFiles((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    queue.current = queue.current
      .catch(() => {})
      .then(() => removeMaterial(id))
      .catch(() =>
        setFileNote(
          "File removed from this session, but browser deletion failed. Retry Clear this intake to remove stored copies.",
        ),
      );
    await queue.current;
  }
  async function clear() {
    setBusy(true);
    await queue.current.catch(() => {});
    let fieldsCleared = true;
    let blobsCleared = true;
    try {
      localStorage.removeItem(INTAKE_KEY);
    } catch {
      fieldsCleared = false;
    }
    try {
      await clearMaterials();
    } catch {
      blobsCleared = false;
    }
    setData(emptyIntake());
    setFiles(new Map());
    setSavedFiles(new Set());
    setAuditRecord(null);
    setUploadErrors([]);
    setStorageNote(
      fieldsCleared
        ? ""
        : "Session cleared, but stored answers could not be removed. Browser storage is blocked; retry clearing when it is available.",
    );
    setFileNote(
      blobsCleared
        ? ""
        : "Session cleared, but stored files could not be removed. Retry clearing when browser storage is available.",
    );
    setBusy(false);
  }
  function audit() {
    setAuditRecord({ snapshot: snapshot(data), result: runAudit(data, new Date().toISOString()) });
  }
  const currentAudit =
    auditRecord && auditIsCurrent(data, auditRecord.snapshot) ? auditRecord.result : null;
  return {
    data,
    mutate,
    files,
    savedFiles,
    ready,
    busy,
    storageNote,
    fileNote,
    uploadErrors,
    addFiles,
    removeFile,
    clear,
    audit,
    currentAudit,
    stale: Boolean(auditRecord && !currentAudit),
  };
}
