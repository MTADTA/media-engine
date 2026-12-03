import { useEffect, useRef, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RIGHTS, type Asset } from "@/lib/intake/model";
import { ACCEPT_MEDIA, ACCEPT_TEXT, formatBytes } from "@/lib/intake/uploads";
import { deliverBlob } from "@/lib/intake/exports";
import { TextField } from "./IntakeFields";
function AssetRow({
  asset,
  file,
  saved,
  onUpdate,
  onRemove,
}: {
  asset: Asset;
  file: Blob | undefined;
  saved: boolean;
  onUpdate: (a: Asset) => void;
  onRemove: () => void;
}) {
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file || !asset.mime.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, asset.mime]);
  return (
    <article className="border-b border-border py-5">
      <div className="flex items-start gap-3">
        {preview && (
          <img
            src={preview}
            alt={`Uploaded preview: ${asset.original_filename}`}
            className="h-20 w-20 shrink-0 rounded-md border border-border object-cover"
          />
        )}
        <div className="min-w-0 flex-1">
          <h4 className="break-all text-sm font-semibold">{asset.original_filename}</h4>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            {asset.mime} · {formatBytes(asset.bytes)}
            {asset.duration !== null ? ` · ${asset.duration.toFixed(1)} seconds` : ""}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {asset.inspection_status === "metadata_only_not_inspected"
              ? "Metadata only. Media not semantically inspected."
              : "Text supplied. Not independently verified."}
          </p>
          <p className={`mt-1 text-xs ${file && saved ? "text-signal" : "text-muted-foreground"}`}>
            {!file
              ? "Original unavailable. Re-add the file for materials ZIP."
              : saved
                ? "Original saved in this browser."
                : "Original available in this session only."}
          </p>
          <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
            Evidence: {asset.id}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0"
          onClick={onRemove}
          aria-label={`Remove ${asset.original_filename}`}
          title="Remove file"
        >
          <Trash2 />
        </Button>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_180px]">
        <TextField
          label={`Owner context for ${asset.original_filename}`}
          value={asset.context}
          onChange={(context) => onUpdate({ ...asset, context })}
          hint="Describe the material and intended use. This is an owner report, not a media inspection."
        />
        <div>
          <label className="block text-sm font-medium" htmlFor={`rights-${asset.id}`}>
            Rights status
          </label>
          <select
            id={`rights-${asset.id}`}
            value={asset.rights}
            onChange={(e) => {
              const rights = RIGHTS.find((v) => v === e.target.value);
              if (rights) onUpdate({ ...asset, rights });
            }}
            className="brand-input h-12"
          >
            {RIGHTS.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
      </div>
      {file && (
        <Button
          variant="link"
          className="mt-2 min-h-11 px-0"
          onClick={() => void deliverBlob(file, asset.archive_filename)}
        >
          <Download />
          Download original
        </Button>
      )}
    </article>
  );
}
export function Uploads({
  role,
  assets,
  files,
  savedFiles,
  busy,
  onAdd,
  onUpdate,
  onRemove,
}: {
  role: Asset["role"];
  assets: Asset[];
  files: Map<string, Blob>;
  savedFiles: Set<string>;
  busy: boolean;
  onAdd: (files: File[], role: Asset["role"]) => Promise<void>;
  onUpdate: (a: Asset) => void;
  onRemove: (id: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const textOnly = role !== "content";
  return (
    <div className="mt-5">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!busy) void onAdd(Array.from(e.dataTransfer.files), role);
        }}
        className="rounded-md border border-dashed border-input bg-surface-subtle p-5"
      >
        <input
          ref={input}
          type="file"
          multiple
          accept={textOnly ? ACCEPT_TEXT : ACCEPT_MEDIA}
          className="sr-only"
          tabIndex={-1}
          aria-label={`Upload ${role} files`}
          onChange={(e) => {
            if (e.target.files) void onAdd(Array.from(e.target.files), role);
            e.target.value = "";
          }}
        />
        <Button
          variant="outline"
          className="min-h-12"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload />
          {busy ? "Reading materials..." : `Choose ${textOnly ? "text" : "content"} files`}
        </Button>
        <p className="mt-3 text-sm text-muted-foreground">
          Choose files or drop them here.{" "}
          {textOnly
            ? "TXT, MD, JSON, CSV (up to 200 KB each)."
            : "JPG, JPEG, PNG, WebP, GIF; MP4, WebM, MOV; MP3, WAV, M4A, OGG; TXT, MD, JSON, CSV."}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          50 MB per file. 150 MB total. Text up to 200 KB. No .env, .pem, .key, credentials, HTML or
          scripts.
        </p>
      </div>
      <div>
        {assets
          .filter((a) => a.role === role)
          .map((a) => (
            <AssetRow
              key={a.id}
              asset={a}
              file={files.get(a.id)}
              saved={savedFiles.has(a.id)}
              onUpdate={onUpdate}
              onRemove={() => onRemove(a.id)}
            />
          ))}
      </div>
    </div>
  );
}
