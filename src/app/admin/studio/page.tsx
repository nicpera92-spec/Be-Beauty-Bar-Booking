"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CapCutStudio } from "@/components/studio/CapCutStudio";
import { useStudioTheme } from "@/components/studio/useStudioTheme";
import type { StudioServiceOption } from "@/lib/studio/types";

const ADMIN_TOKEN_KEY = "admin-token";
const STUDIO_HANDOFF_KEY = "admin-studio-handoff";

function consumeAuthHandoffIfPresent(): string | null {
  if (typeof window === "undefined") return null;
  const existing = sessionStorage.getItem(ADMIN_TOKEN_KEY);
  if (existing) return existing;

  try {
    const raw = localStorage.getItem(STUDIO_HANDOFF_KEY);
    if (!raw) return null;
    localStorage.removeItem(STUDIO_HANDOFF_KEY);
    const parsed = JSON.parse(raw) as { token?: string; role?: string; ts?: number };
    // Only accept handoff tokens created within the last 60 seconds
    if (
      typeof parsed.token === "string" &&
      parsed.token.length > 0 &&
      typeof parsed.ts === "number" &&
      Date.now() - parsed.ts < 60_000
    ) {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, parsed.token);
      if (parsed.role) {
        sessionStorage.setItem("admin-role", parsed.role);
      }
      return parsed.token;
    }
  } catch {
    // Ignore malformed storage data
  }
  return null;
}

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
  useStudioTheme();
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [services, setServices] = useState<StudioServiceOption[]>([]);
  const [businessName, setBusinessName] = useState<string | undefined>(undefined);
  const [instagramHandle, setInstagramHandle] = useState<string | undefined>(undefined);
  const [businessAddress, setBusinessAddress] = useState<string | undefined>(undefined);

  useEffect(() => {
    const token = consumeAuthHandoffIfPresent();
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
        if (typeof s.businessAddress === "string" && s.businessAddress.trim()) {
          setBusinessAddress(s.businessAddress.trim());
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [authorized]);

  if (authorized !== true) {
    return (
      <div className="studio-bright-theme fixed inset-0 z-50 flex items-center justify-center bg-[#f4f7fb] text-sm font-medium text-[#1e3a5f]">
        {authorized === false ? "Redirecting to admin login…" : "Opening Content Studio…"}
      </div>
    );
  }

  return (
    <CapCutStudio
      services={services}
      businessName={businessName}
      instagramHandle={instagramHandle}
      businessAddress={businessAddress}
    />
  );
}
