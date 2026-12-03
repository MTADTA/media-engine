import { useId } from "react";
import { safePublicUrl } from "@/lib/intake/model";
export function TextField({
  label,
  value,
  onChange,
  multiline = false,
  hint = "",
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  hint?: string;
  type?: "text" | "date" | "url";
}) {
  const id = useId();
  const invalid = type === "url" && Boolean(value.trim()) && !safePublicUrl(value);
  const common = {
    id,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
    className: "brand-input",
    maxLength: 12000,
    "aria-invalid": invalid,
    "aria-describedby": `${id}-hint`,
  };
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {multiline ? (
        <textarea {...common} rows={3} className="brand-input min-h-24 py-3" />
      ) : (
        <input {...common} type={type} className="brand-input h-12" />
      )}
      <p
        id={`${id}-hint`}
        className={`mt-1 text-xs leading-relaxed ${invalid ? "text-destructive" : "text-muted-foreground"}`}
      >
        {invalid
          ? "Use a public http(s) URL without passwords, tokens or secret query parameters."
          : hint}
      </p>
    </div>
  );
}
