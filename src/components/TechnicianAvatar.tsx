"use client";

import { useCallback, useState } from "react";
import TechnicianPhotoLightbox from "@/components/TechnicianPhotoLightbox";

export default function TechnicianAvatar({
  name,
  photoUrl,
  className,
  textClassName,
  enlargeOnClick = false,
}: {
  name: string;
  photoUrl?: string | null;
  className: string;
  textClassName?: string;
  enlargeOnClick?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const closePhoto = useCallback(() => setOpen(false), []);
  const initial = name.trim().charAt(0) || "?";
  const showPhoto = Boolean(photoUrl && !failed);

  const image = showPhoto ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photoUrl ?? ""}
      alt=""
      className={`${className} object-cover`}
      onError={() => setFailed(true)}
    />
  ) : (
    <div className={`${className} flex items-center justify-center ${textClassName ?? ""}`} aria-hidden>
      {initial}
    </div>
  );

  if (!enlargeOnClick || !showPhoto || !photoUrl) {
    return image;
  }

  return (
    <>
      <button
        type="button"
        className="shrink-0 rounded-full touch-manipulation"
        aria-label={`View ${name}'s photo`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") event.stopPropagation();
        }}
      >
        {image}
      </button>
      {open && (
        <TechnicianPhotoLightbox name={name} photoUrl={photoUrl} onClose={closePhoto} />
      )}
    </>
  );
}
