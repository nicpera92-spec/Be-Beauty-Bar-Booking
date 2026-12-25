"use client";

import { useState } from "react";

export default function TechnicianAvatar({
  name,
  photoUrl,
  className,
  textClassName,
}: {
  name: string;
  photoUrl?: string | null;
  className: string;
  textClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const initial = name.trim().charAt(0) || "?";

  if (photoUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        className={`${className} object-cover`}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div className={`${className} flex items-center justify-center ${textClassName ?? ""}`} aria-hidden>
      {initial}
    </div>
  );
}
