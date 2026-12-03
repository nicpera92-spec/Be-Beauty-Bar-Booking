"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export default function Footer() {
  const pathname = usePathname() ?? "";
  const [businessName, setBusinessName] = useState("Be Beauty Bar");

  useEffect(() => {
    if (pathname.startsWith("/admin/studio")) return;
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data?.businessName) {
          setBusinessName(data.businessName);
        }
      })
      .catch(() => {});
  }, [pathname]);

  if (pathname.startsWith("/admin/studio")) return null;

  return (
    <footer className="border-t border-slate-200 bg-white/90 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] text-center">
      <p className="text-slate-500 text-sm">
        © {new Date().getFullYear()} {businessName}
      </p>
    </footer>
  );
}
