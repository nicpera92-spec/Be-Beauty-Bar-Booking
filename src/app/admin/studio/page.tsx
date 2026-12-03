"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { ContentStudio } from "@/components/studio/ContentStudio";
import type { StudioServiceOption } from "@/lib/studio/types";

const ADMIN_TOKEN_KEY = "admin-token";

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const t = sessionStorage.getItem(ADMIN_TOKEN_KEY);
  return t ? { Authorization: `Bearer ${t}` } : {};
}

type RawService = {
  id: string;
  name: string;
  category?: string | null;
  price?: number | string | null;
  durationMin?: number | null;
  description?: string | null;
  active?: boolean;
};

export default function AdminStudioPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [staffName, setStaffName] = useState<string | null>(null);
  const [services, setServices] = useState<StudioServiceOption[]>([]);
  const [businessName, setBusinessName] = useState<string | undefined>(undefined);
  const [instagramHandle, setInstagramHandle] = useState<string | undefined>(undefined);

  useEffect(() => {
    const token = sessionStorage.getItem(ADMIN_TOKEN_KEY);
    if (!token) {
      setAuthorized(false);
      router.replace("/admin");
      return;
    }

    let cancelled = false;

    fetch("/api/admin/verify-session", {
      headers: getAuthHeaders(),
      cache: "no-store",
    })
      .then((r) => {
        if (!r.ok) {
          sessionStorage.removeItem(ADMIN_TOKEN_KEY);
          sessionStorage.removeItem("admin-role");
          router.replace("/admin");
          return null;
        }
        return r.json();
      })
      .then((data) => {
        if (cancelled || !data) return;
        if (data.role) {
          sessionStorage.setItem("admin-role", data.role);
        }
        // Strictly owner-only access
        if (data.role !== "master") {
          setAuthorized(false);
          router.replace("/admin");
          return;
        }
        setStaffName(typeof data.name === "string" ? data.name : null);
        setAuthorized(true);
      })
      .catch(() => {
        if (!cancelled) {
          setAuthorized(false);
          router.replace("/admin");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  // Load salon services and brand defaults (read-only; never mutates booking data)
  useEffect(() => {
    if (!authorized) return;
    let cancelled = false;

    fetch("/api/admin/services", { headers: getAuthHeaders(), cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: RawService[]) => {
        if (cancelled || !Array.isArray(list)) return;
        const mapped: StudioServiceOption[] = list
          .filter((s) => s.active !== false)
          .map((s) => ({
            id: s.id,
            name: s.name,
            category: s.category ?? "Signature Treatment",
            price: Number(s.price ?? 0),
            durationMin: Number(s.durationMin ?? 60),
          }));
        setServices(mapped);
      })
      .catch(() => {});

    fetch("/api/admin/settings", { headers: getAuthHeaders(), cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => {
        if (cancelled || !s) return;
        if (typeof s.businessName === "string" && s.businessName.trim()) {
          setBusinessName(s.businessName.trim());
        }
        if (typeof s.instagramHandle === "string" && s.instagramHandle.trim()) {
          const handle = s.instagramHandle.trim();
          setInstagramHandle(handle.startsWith("@") ? handle : `@${handle}`);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [authorized]);

  if (authorized !== true) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 text-center text-sm text-charcoal/60">
        {authorized === false ? "Redirecting to admin login…" : "Verifying owner access…"}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
      <AdminNav staffRole="master" staffName={staffName} />
      <ContentStudio
        services={services}
        businessName={businessName}
        instagramHandle={instagramHandle}
      />
    </div>
  );
}
