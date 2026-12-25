"use client";

import { useId, useRef, useState } from "react";
import TechnicianAvatar from "@/components/TechnicianAvatar";
import { prepareTechnicianPhoto } from "@/lib/prepareTechnicianPhoto";
import { TECHNICIAN_PHOTO_ACCEPT } from "@/lib/technicianPhoto";

type TechnicianPhotoEditorProps = {
  name: string;
  photoUrl: string | null;
  disabled?: boolean;
  compact?: boolean;
  onUpload: (photo: Blob) => Promise<void>;
  onRemove: () => Promise<void>;
};

export default function TechnicianPhotoEditor({
  name,
  photoUrl,
  disabled = false,
  compact = false,
  onUpload,
  onRemove,
}: TechnicianPhotoEditorProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const shownUrl = previewUrl ?? photoUrl;
  const locked = disabled || busy;

  const chooseFile = () => {
    if (locked) return;
    inputRef.current?.click();
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    let localPreview: string | null = null;
    try {
      const prepared = await prepareTechnicianPhoto(file);
      localPreview = URL.createObjectURL(prepared);
      setPreviewUrl(localPreview);
      await onUpload(prepared);
      setPreviewUrl(null);
    } catch (err) {
      setPreviewUrl(null);
      setError(err instanceof Error ? err.message : "Could not upload that photo.");
    } finally {
      if (localPreview) URL.revokeObjectURL(localPreview);
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const remove = async () => {
    if (locked || !photoUrl) return;
    if (!confirm(`Remove ${name}'s photo? Customers will see the first letter of the name again.`)) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onRemove();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove that photo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={compact ? "flex items-center gap-3" : "space-y-4"}>
      <div className={compact ? "shrink-0" : "flex flex-col items-center"}>
        <TechnicianAvatar
          name={name}
          photoUrl={shownUrl}
          enlargeOnClick
          className={
            compact
              ? "w-16 h-16 rounded-full border border-slate-200 bg-slate-100"
              : "w-28 h-28 rounded-full border border-slate-200 bg-slate-100"
          }
          textClassName={compact ? "font-serif text-2xl text-slate-500" : "font-serif text-4xl text-slate-500"}
        />
      </div>
      <div className={compact ? "min-w-0" : "text-center sm:text-left"}>
        {!compact && (
          <p className="text-sm text-slate-500 mb-3">
            This picture is shown to customers when they choose a technician.
          </p>
        )}
        <div className={`flex flex-wrap gap-2 ${compact ? "" : "justify-center sm:justify-start"}`}>
          <button
            type="button"
            onClick={chooseFile}
            disabled={locked}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-charcoal text-sm hover:bg-slate-50 disabled:opacity-50 min-h-[40px]"
          >
            {busy ? "Saving…" : photoUrl ? "Change photo" : "Upload photo"}
          </button>
          {photoUrl && (
            <button
              type="button"
              onClick={remove}
              disabled={locked}
              className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-sm hover:bg-red-50 disabled:opacity-50 min-h-[40px]"
            >
              Remove photo
            </button>
          )}
        </div>
        {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={TECHNICIAN_PHOTO_ACCEPT}
          className="sr-only"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>
    </div>
  );
}

export async function uploadTechnicianPhoto(
  url: string,
  photo: Blob,
  headers: Record<string, string>
) {
  const body = new FormData();
  body.append("photo", photo, "photo.jpg");
  const res = await fetch(url, { method: "POST", headers, body });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Could not upload that photo.");
  return data as { photoUrl: string | null; hasPhoto: boolean };
}

export async function deleteTechnicianPhoto(url: string, headers: Record<string, string>) {
  const res = await fetch(url, { method: "DELETE", headers });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Could not remove that photo.");
  return data as { photoUrl: string | null; hasPhoto: boolean };
}
