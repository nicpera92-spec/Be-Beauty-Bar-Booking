"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import Link from "next/link";
import { formatCurrency, formatDurationHours } from "@/lib/format";
import { useRouter } from "next/navigation";
import { orderCategories } from "@/lib/categoryOrder";
import { depositFromPercent, formatDepositPercent, isValidDepositPercent } from "@/lib/deposit";
import NumberField from "@/components/NumberField";

const ADMIN_TOKEN_KEY = "admin-token";

type DepositMode = "amount" | "percent";

type DepositForm = {
  price: number;
  depositAmount: number;
  depositMode: DepositMode;
  depositPercent: number;
  requiresDeposit: boolean;
};

function effectiveDeposit(form: DepositForm): number {
  if (!form.requiresDeposit) return 0;
  return form.depositMode === "percent"
    ? depositFromPercent(form.price, form.depositPercent)
    : form.depositAmount;
}

function depositFormError(form: DepositForm): string | null {
  if (!form.requiresDeposit) return null;
  if (form.depositMode === "percent" && !isValidDepositPercent(form.depositPercent)) {
    return "Deposit percentage must be more than 0 and no more than 100.";
  }
  if (effectiveDeposit(form) > form.price) return "Deposit cannot exceed full price.";
  return null;
}

function initialDepositPercent(price: number, depositAmount: number): number {
  return price > 0 ? Math.round((depositAmount / price) * 100) : 20;
}

function DepositField({
  form,
  onChange,
}: {
  form: DepositForm;
  onChange: (patch: Partial<DepositForm>) => void;
}) {
  const percentMode = form.depositMode === "percent";
  const switchMode = (mode: DepositMode) => {
    if (mode === form.depositMode) return;
    if (mode === "percent") {
      onChange({
        depositMode: mode,
        depositPercent: initialDepositPercent(form.price, form.depositAmount),
      });
    } else {
      onChange({ depositMode: mode, depositAmount: effectiveDeposit(form) });
    }
  };
  const toggleClass = (active: boolean) =>
    `px-2 py-0.5 text-[11px] font-medium transition ${
      active ? "bg-navy text-white" : "bg-white text-charcoal/60 hover:bg-slate-50"
    }`;

  return (
    <div>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="block text-xs text-charcoal/60">
          Deposit ({percentMode ? "%" : "£"})
        </label>
        <div
          className="inline-flex rounded-md border border-slate-200 overflow-hidden"
          role="group"
          aria-label="Deposit type"
        >
          <button
            type="button"
            onClick={() => switchMode("amount")}
            disabled={!form.requiresDeposit}
            aria-pressed={!percentMode}
            className={toggleClass(!percentMode)}
          >
            £
          </button>
          <button
            type="button"
            onClick={() => switchMode("percent")}
            disabled={!form.requiresDeposit}
            aria-pressed={percentMode}
            className={toggleClass(percentMode)}
          >
            %
          </button>
        </div>
      </div>
      <NumberField
        key={form.depositMode}
        min={0}
        max={percentMode ? 100 : undefined}
        step={percentMode ? 1 : 0.01}
        value={percentMode ? form.depositPercent : form.depositAmount}
        disabled={!form.requiresDeposit}
        onValueChange={(value) =>
          onChange(percentMode ? { depositPercent: value } : { depositAmount: value })
        }
        className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white disabled:bg-slate-100 disabled:text-charcoal/40"
      />
      {percentMode && form.requiresDeposit && (
        <p className="text-xs text-charcoal/50 mt-1">
          = {formatCurrency(effectiveDeposit(form))} of {formatCurrency(form.price)}
        </p>
      )}
    </div>
  );
}

const MIN_DURATION_MIN = 5;
const MAX_DURATION_HOURS = 12;

function DurationFields({
  durationMin,
  onChange,
}: {
  durationMin: number;
  onChange: (durationMin: number) => void;
}) {
  const hours = Math.floor(Math.max(0, durationMin) / 60);
  const minutes = Math.max(0, durationMin) % 60;
  const inputClass =
    "w-full min-w-0 px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white";
  return (
    <div>
      <label className="block text-xs text-charcoal/60 mb-1">Duration</label>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex items-center gap-2">
          <NumberField
            integer
            min={0}
            max={MAX_DURATION_HOURS}
            value={hours}
            onValueChange={(h) => onChange(h * 60 + minutes)}
            aria-label="Hours"
            className={inputClass}
          />
          <span className="text-sm text-charcoal/60 shrink-0">hours</span>
        </div>
        <div className="flex items-center gap-2">
          <NumberField
            integer
            min={0}
            max={59}
            value={minutes}
            onValueChange={(m) => onChange(hours * 60 + m)}
            aria-label="Minutes"
            className={inputClass}
          />
          <span className="text-sm text-charcoal/60 shrink-0">min</span>
        </div>
      </div>
    </div>
  );
}

function durationError(durationMin: number): string | null {
  if (!Number.isInteger(durationMin) || durationMin < MIN_DURATION_MIN) {
    return "Duration must be at least 5 minutes.";
  }
  if (durationMin > MAX_DURATION_HOURS * 60) {
    return `Duration cannot be more than ${MAX_DURATION_HOURS} hours.`;
  }
  return null;
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const t = sessionStorage.getItem(ADMIN_TOKEN_KEY);
  return t ? { Authorization: `Bearer ${t}` } : {};
}

type Service = {
  id: string;
  technicianId: string;
  technician?: {
    id: string;
    name: string;
    role: string;
    active: boolean;
  } | null;
  name: string;
  category: string;
  durationMin: number;
  price: number;
  depositAmount: number;
  depositPercent: number | null;
  requiresDeposit: boolean;
  description: string | null;
  active: boolean;
};

type Technician = {
  id: string;
  name: string;
  role: string;
  active: boolean;
  categoryOrder?: string | null;
};

const categoryLabels: Record<string, string> = {
  nails: "Nails",
  lash: "Lash Extensions",
  "permanent-makeup": "Permanent Makeup",
};

// Helper to format category name for display
function formatCategoryName(category: string): string {
  if (categoryLabels[category]) {
    return categoryLabels[category];
  }
  // Format custom categories: "facial-treatments" -> "Facial Treatments"
  return category
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export default function AdminServicesPage() {
  const router = useRouter();
  const [hasToken, setHasToken] = useState<boolean | null>(null);
  const [isMaster, setIsMaster] = useState(false);
  const [services, setServices] = useState<Service[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [defaultDeposit, setDefaultDeposit] = useState<number | null>(null);
  const [defaultPrice, setDefaultPrice] = useState<number | null>(null);

  const fetchServices = () => {
    fetch(`/api/admin/services?_=${Date.now()}`, { headers: getAuthHeaders(), cache: "no-store" })
      .then((r) => {
        if (r.status === 401) {
          sessionStorage.removeItem(ADMIN_TOKEN_KEY);
          router.replace("/admin");
          return [];
        }
        return r.json();
      })
      .then((data) => setServices(Array.isArray(data) ? data : []))
      .catch(() => {});
  };

  const fetchTechnicians = () => {
    fetch(`/api/admin/technicians?_=${Date.now()}`, {
      headers: getAuthHeaders(),
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setTechnicians(Array.isArray(data) ? data : []))
      .catch(() => setTechnicians([]));
  };

  useEffect(() => {
    const token = sessionStorage.getItem(ADMIN_TOKEN_KEY);
    setHasToken(!!token);
    if (!token) return;
    setIsMaster(sessionStorage.getItem("admin-role") === "master");
    // Confirm role from the server so price/deposit locking is reliable.
    fetch("/api/admin/verify-session", { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.role) return;
        sessionStorage.setItem("admin-role", data.role);
        setIsMaster(data.role === "master");
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!hasToken) return;
    fetchServices();
    if (isMaster) fetchTechnicians();
    fetch("/api/admin/settings", { headers: getAuthHeaders() })
      .then((r) => (r.status === 401 ? null : r.json()))
      .then((data) => {
        if (data?.defaultDepositAmount != null) setDefaultDeposit(data.defaultDepositAmount);
        else setDefaultDeposit(null);
        if (data?.defaultPrice != null) setDefaultPrice(data.defaultPrice);
        else setDefaultPrice(null);
      })
      .catch(() => {});
  }, [hasToken, isMaster]);

  const techById = useMemo(() => {
    const m = new Map<string, Technician>();
    for (const t of technicians) m.set(t.id, t);
    return m;
  }, [technicians]);

  // Group services by technician so each technician's services sit together.
  // The owner (master) group is shown first, then the rest alphabetically.
  const serviceGroups = useMemo(() => {
    if (!isMaster) {
      return [{ tech: null as Service["technician"], items: services }];
    }
    const map = new Map<string, { tech: Service["technician"]; items: Service[] }>();
    for (const s of services) {
      const key = s.technicianId;
      if (!map.has(key)) map.set(key, { tech: s.technician ?? null, items: [] });
      map.get(key)!.items.push(s);
    }
    return Array.from(map.values()).sort((a, b) => {
      const aMaster = a.tech?.role === "master" ? 0 : 1;
      const bMaster = b.tech?.role === "master" ? 0 : 1;
      if (aMaster !== bMaster) return aMaster - bMaster;
      return (a.tech?.name ?? "").localeCompare(b.tech?.name ?? "");
    });
  }, [services, isMaster]);

  if (hasToken === null) return null;
  if (!hasToken) {
    router.replace("/admin");
    return null;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <Link href="/admin" className="text-sm text-sky-600 hover:underline mb-6 inline-block">
        ← Back to admin
      </Link>
      <h1 className="font-serif text-2xl font-semibold text-charcoal mb-2">
        {typeof window !== "undefined" && sessionStorage.getItem("admin-role") === "technician"
          ? "My services"
          : "Services & time slots"}
      </h1>
      <p className="text-slate-500 text-sm mb-8">
        Each service has a <strong>full price</strong> and <strong>deposit</strong> (deposit ≤ price).
        Set defaults in{" "}
        <Link href="/admin/settings" className="text-sky-600 hover:underline">
          Business settings
        </Link>
        ; time slots use working hours and interval from there.
      </p>

      <div className="space-y-8">
        {serviceGroups.map((group) => (
          <div key={group.tech?.id ?? "all"} className="space-y-4">
            {isMaster && group.tech && (
              <h2 className="font-medium text-charcoal flex items-center gap-2 pb-1 border-b border-slate-200">
                {group.tech.name}
                {group.tech.role === "master" && (
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                    Owner
                  </span>
                )}
              </h2>
            )}
            {isMaster && group.tech && (
              <CategoryOrderControl
                technicianId={group.tech.id}
                categories={orderCategories(
                  Array.from(new Set(group.items.map((s) => s.category))),
                  techById.get(group.tech.id)?.categoryOrder ?? null
                )}
                getAuthHeaders={getAuthHeaders}
              />
            )}
            {group.items.map((s, index) => (
              <AdminServiceRow
                key={s.id}
                service={s}
                index={index}
                totalServices={group.items.length}
                services={group.items}
                getAuthHeaders={getAuthHeaders}
                onUpdate={fetchServices}
                allServices={services}
                isMaster={isMaster}
              />
            ))}
          </div>
        ))}
      </div>

      <AddServiceForm
        getAuthHeaders={getAuthHeaders}
        defaultDeposit={defaultDeposit ?? 20}
        defaultPrice={defaultPrice ?? 50}
        onAdded={fetchServices}
        isMaster={isMaster}
        technicians={technicians}
      />
    </div>
  );
}

function AdminServiceRow({
  service,
  index,
  totalServices,
  services,
  getAuthHeaders,
  onUpdate,
  allServices,
  isMaster,
}: {
  service: Service;
  index: number;
  totalServices: number;
  services: Service[];
  getAuthHeaders: () => Record<string, string>;
  onUpdate: () => void;
  allServices: Service[];
  isMaster: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const formFromService = () => ({
    name: service.name,
    category: service.category,
    durationMin: service.durationMin,
    price: service.price,
    depositAmount: service.depositAmount,
    depositMode: (service.depositPercent != null ? "percent" : "amount") as DepositMode,
    depositPercent:
      service.depositPercent ?? initialDepositPercent(service.price, service.depositAmount),
    requiresDeposit: service.requiresDeposit ?? true,
    description: service.description ?? "",
  });
  const [form, setForm] = useState(formFromService);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  // When not editing, keep form in sync with service (e.g. when revisiting the page or after refetch)
  useEffect(() => {
    if (!editing) {
      setForm(formFromService());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, service.id, service.name, service.category, service.durationMin, service.price, service.depositAmount, service.depositPercent, service.requiresDeposit, service.description]);

  useEffect(() => {
    if (savedAt == null) return;
    const t = setTimeout(() => setSavedAt(null), 3000);
    return () => clearTimeout(t);
  }, [savedAt]);
  
  // Get all unique categories from all services
  const allCategories = Array.from(new Set(allServices.map((s) => s.category)))
    .sort()
    .filter((cat) => cat);

  const save = (closeAfterSave = true) => {
    const depositError = depositFormError(form);
    const badDuration = durationError(Number(form.durationMin));
    if (depositError || badDuration) {
      setSaveError(depositError ?? badDuration);
      return;
    }
    setSaveError(null);
    setSaving(true);
    const payload = {
      name: String(form.name).trim(),
      category: String(form.category).trim(),
      durationMin: Number(form.durationMin) || 30,
      price: Number(form.price) || 0,
      depositAmount: effectiveDeposit(form),
      depositPercent:
        form.requiresDeposit && form.depositMode === "percent" ? form.depositPercent : null,
      requiresDeposit: form.requiresDeposit,
      description: form.description == null ? "" : String(form.description),
    };
    fetch(`/api/admin/services/${service.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify(payload),
    })
      .then((r) => r.json().then((d) => ({ ok: r.ok, status: r.status, data: d })))
      .then(({ ok, status, data }) => {
        if (ok) {
          setSaveError(null);
          setSavedAt(Date.now());
          onUpdate();
          if (closeAfterSave) setEditing(false);
        } else {
          setSaveError(data?.error ?? (status === 401 ? "Session expired" : "Save failed"));
        }
      })
      .catch(() => setSaveError("Save failed"))
      .finally(() => setSaving(false));
  };

  // Auto-save when form changes (debounced) so edits are always persisted
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;
  const formChanged =
    form.name !== service.name ||
    form.category !== service.category ||
    form.durationMin !== service.durationMin ||
    form.price !== service.price ||
    effectiveDeposit(form) !== service.depositAmount ||
    (form.requiresDeposit && form.depositMode === "percent" ? form.depositPercent : null) !==
      (service.depositPercent ?? null) ||
    form.requiresDeposit !== (service.requiresDeposit ?? true) ||
    (form.description ?? "") !== (service.description ?? "");
  const canSave = editing && formChanged && depositFormError(form) === null;

  useEffect(() => {
    if (!canSave) return;
    saveTimeoutRef.current = setTimeout(() => saveRef.current(false), 500);
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [editing, form, formChanged]);

  // Save when user clicks away (e.g. another tab, or before navigating) so edits are less likely to be lost
  useEffect(() => {
    if (!canSave) return;
    const onBlur = () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
      saveRef.current(false);
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [canSave]);

  const toggleActive = () => {
    setSaving(true);
    fetch(`/api/admin/services/${service.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ active: !service.active }),
    })
      .then(() => onUpdate())
      .finally(() => setSaving(false));
  };

  const [reordering, setReordering] = useState(false);
  const moveUp = () => {
    if (index === 0) return;
    setReordering(true);
    const newOrder = [...services];
    [newOrder[index - 1], newOrder[index]] = [newOrder[index], newOrder[index - 1]];
    fetch("/api/admin/services", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ ids: newOrder.map((s) => s.id) }),
    })
      .then((r) => (r.ok ? onUpdate() : Promise.reject()))
      .catch(() => {})
      .finally(() => setReordering(false));
  };
  const moveDown = () => {
    if (index >= totalServices - 1) return;
    setReordering(true);
    const newOrder = [...services];
    [newOrder[index], newOrder[index + 1]] = [newOrder[index + 1], newOrder[index]];
    fetch("/api/admin/services", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ ids: newOrder.map((s) => s.id) }),
    })
      .then((r) => (r.ok ? onUpdate() : Promise.reject()))
      .catch(() => {})
      .finally(() => setReordering(false));
  };

  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const remove = () => {
    if (!confirm("Remove this service permanently? This cannot be undone.")) return;
    setRemoveError(null);
    setRemoving(true);
    fetch(`/api/admin/services/${service.id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    })
      .then((r) => r.json().then((d) => ({ ok: r.ok, data: d })))
      .then(({ ok, data }) => {
        if (ok) onUpdate();
        else setRemoveError(data?.error ?? "Could not remove service.");
      })
      .catch(() => setRemoveError("Could not remove service."))
      .finally(() => setRemoving(false));
  };

  return (
    <div
      className={`p-4 rounded-xl border bg-white ${
        service.active ? "border-slate-200" : "border-slate-200 opacity-60"
      }`}
    >
      {editing ? (
        <div className="space-y-3">
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white"
            placeholder="Service name"
          />
          <div>
            <label className="block text-xs text-charcoal/60 mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white"
            >
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {formatCategoryName(cat)}
                </option>
              ))}
            </select>
            <p className="text-xs text-charcoal/40 mt-1">
              To create a new category, use the "Add service" form below.
            </p>
          </div>
          <DurationFields
            durationMin={form.durationMin}
            onChange={(durationMin) => setForm((f) => ({ ...f, durationMin }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-charcoal/60 mb-1">
                Full price (£)
              </label>
              <NumberField
                min={0}
                step={0.01}
                value={form.price}
                onValueChange={(price) => setForm((f) => ({ ...f, price }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white"
              />
            </div>
            <DepositField form={form} onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.requiresDeposit}
              onChange={(e) =>
                setForm((f) => ({ ...f, requiresDeposit: e.target.checked }))
              }
              className="w-4 h-4 rounded border-slate-300 text-navy focus:ring-navy/20"
            />
            <span className="text-sm text-charcoal">
              Require a deposit to confirm bookings
            </span>
          </label>
          {!form.requiresDeposit && (
            <p className="text-xs text-charcoal/50 -mt-1">
              No deposit needed — bookings for this service are confirmed instantly.
            </p>
          )}
          {saveError && (
            <p className="text-sm text-red-600">{saveError}</p>
          )}
          <textarea
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            rows={2}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white resize-none"
            placeholder="Description (optional)"
          />
          <div className="flex gap-2 items-center">
            <button
              type="button"
              onClick={() => save(true)}
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-navy text-white text-sm font-medium hover:bg-navy-light disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
            {savedAt && Date.now() - savedAt < 3000 && (
              <span className="text-sm text-emerald-600 font-medium">Saved</span>
            )}
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setSaveError(null);
                setForm(formFromService());
              }}
              className="px-4 py-2 rounded-lg border border-slate-200 text-charcoal text-sm hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-medium text-charcoal">{service.name}</h3>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="text-xs text-charcoal/50">
                  {formatCategoryName(service.category)}
                </span>
                {isMaster && service.technician?.name && (
                  <span className="inline-block text-xs font-medium px-2 py-0.5 rounded-full bg-navy/10 text-navy">
                    {service.technician.name}
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold text-charcoal mt-1">
                {formatDurationHours(service.durationMin)} · {formatCurrency(service.price)} ·{" "}
                {service.requiresDeposit
                  ? `${formatCurrency(service.depositAmount)} deposit${
                      service.depositPercent != null
                        ? ` (${formatDepositPercent(service.depositPercent)})`
                        : ""
                    }`
                  : "No deposit"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0 items-center">
              <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={moveUp}
                  disabled={index === 0 || reordering}
                  className="px-2 py-1.5 text-charcoal/70 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-sm"
                  title="Move up"
                >
                  ▲
                </button>
                <button
                  type="button"
                  onClick={moveDown}
                  disabled={index >= totalServices - 1 || reordering}
                  className="px-2 py-1.5 text-charcoal/70 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-sm border-l border-slate-200"
                  title="Move down"
                >
                  ▼
                </button>
              </div>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-sky-600 text-sm hover:bg-slate-50"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={toggleActive}
                disabled={saving || removing}
                className="px-3 py-1.5 rounded-lg border border-gray-200 text-charcoal/70 text-sm hover:bg-gray-50 disabled:opacity-50"
              >
                {service.active ? "Hide" : "Show"}
              </button>
              <button
                type="button"
                onClick={remove}
                disabled={saving || removing}
                className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-sm hover:bg-red-50 disabled:opacity-50"
              >
                {removing ? "Removing…" : "Remove"}
              </button>
              {removeError && (
                <span className="text-sm text-red-600">{removeError}</span>
              )}
            </div>
          </div>
          {service.description && (
            <div className="mt-3 w-full">
              <button
                type="button"
                onClick={() => setDescriptionExpanded((e) => !e)}
                className="text-sm text-charcoal hover:underline"
              >
                {descriptionExpanded ? "Hide description ▲" : "View description ▼"}
              </button>
              {descriptionExpanded && (
                <p className="text-sm text-charcoal/60 mt-1.5 w-full">
                  {service.description}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CategoryOrderControl({
  technicianId,
  categories,
  getAuthHeaders,
}: {
  technicianId: string;
  categories: string[];
  getAuthHeaders: () => Record<string, string>;
}) {
  const [order, setOrder] = useState<string[]>(categories);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const categoriesKey = categories.join("|");
  useEffect(() => {
    setOrder(categories);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoriesKey]);

  useEffect(() => {
    if (savedAt == null) return;
    const t = setTimeout(() => setSavedAt(null), 3000);
    return () => clearTimeout(t);
  }, [savedAt]);

  const persist = (next: string[]) => {
    setSaving(true);
    fetch(`/api/admin/technicians/${technicianId}/category-order`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ order: next }),
    })
      .then((r) => {
        if (r.ok) setSavedAt(Date.now());
      })
      .catch(() => {})
      .finally(() => setSaving(false));
  };

  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[idx], next[j]] = [next[j], next[idx]];
    setOrder(next);
    persist(next);
  };

  if (order.length < 2) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
      <p className="text-xs font-medium text-charcoal/70 mb-2">
        Category order on booking page
      </p>
      <div className="flex flex-col gap-1.5">
        {order.map((cat, idx) => (
          <div
            key={cat}
            className="flex items-center justify-between gap-2 rounded-md bg-white border border-slate-200 px-2.5 py-1.5"
          >
            <span className="text-sm text-charcoal">{formatCategoryName(cat)}</span>
            <div className="flex items-center border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => move(idx, -1)}
                disabled={idx === 0 || saving}
                className="px-2 py-1 text-charcoal/70 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs"
                title="Move up"
              >
                ▲
              </button>
              <button
                type="button"
                onClick={() => move(idx, 1)}
                disabled={idx === order.length - 1 || saving}
                className="px-2 py-1 text-charcoal/70 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs border-l border-slate-200"
                title="Move down"
              >
                ▼
              </button>
            </div>
          </div>
        ))}
      </div>
      {savedAt && <p className="text-xs text-emerald-600 mt-2">Saved</p>}
    </div>
  );
}

function AddServiceForm({
  getAuthHeaders,
  defaultDeposit,
  defaultPrice,
  onAdded,
  isMaster,
  technicians,
}: {
  getAuthHeaders: () => Record<string, string>;
  defaultDeposit: number;
  defaultPrice: number;
  onAdded: () => void;
  isMaster: boolean;
  technicians: Technician[];
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    technicianId: "",
    name: "",
    category: "nails" as string,
    durationMin: 60,
    price: defaultPrice,
    depositAmount: defaultDeposit,
    depositMode: "amount" as DepositMode,
    depositPercent: initialDepositPercent(defaultPrice, defaultDeposit),
    requiresDeposit: true,
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [creatingNewCategory, setCreatingNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  const openForm = () => {
    setForm((f) => ({
      ...f,
      technicianId: f.technicianId || technicians.find((t) => t.active)?.id || technicians[0]?.id || "",
      price: defaultPrice,
      depositAmount: defaultDeposit,
    }));
    setSubmitError(null);
    setCreatingNewCategory(false);
    setNewCategoryName("");
    setOpen(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const depositError = depositFormError(form);
    const badDuration = durationError(Number(form.durationMin));
    if (depositError || badDuration) {
      setSubmitError(depositError ?? badDuration);
      return;
    }
    if (creatingNewCategory && !newCategoryName.trim()) {
      setSubmitError("Please enter a category name.");
      return;
    }
    if (isMaster && !form.technicianId) {
      setSubmitError("Please choose a technician.");
      return;
    }
    setSubmitError(null);
    setSaving(true);
    
    // If creating a new category, use the new category name (convert to slug)
    const categoryToUse = creatingNewCategory 
      ? newCategoryName.trim().toLowerCase().replace(/\s+/g, "-")
      : form.category;
    
    const { depositMode, ...fields } = form;
    fetch("/api/admin/services", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({
        ...fields,
        category: categoryToUse,
        depositAmount: effectiveDeposit(form),
        depositPercent:
          form.requiresDeposit && depositMode === "percent" ? form.depositPercent : null,
      }),
    })
      .then((r) => r.json().then((d) => ({ ok: r.ok, data: d })))
      .then(({ ok, data }) => {
        if (ok) {
          onAdded();
          setOpen(false);
          setForm({
            technicianId: technicians.find((t) => t.active)?.id || technicians[0]?.id || "",
            name: "",
            category: "nails",
            durationMin: 60,
            price: defaultPrice,
            depositAmount: defaultDeposit,
            depositMode: "amount",
            depositPercent: initialDepositPercent(defaultPrice, defaultDeposit),
            requiresDeposit: true,
            description: "",
          });
          setCreatingNewCategory(false);
          setNewCategoryName("");
        } else {
          setSubmitError(data?.error ?? "Add failed");
        }
      })
      .catch(() => setSubmitError("Add failed"))
      .finally(() => setSaving(false));
  };

  return (
    <div className="mt-8 pt-8 border-t border-slate-200">
      {!open ? (
        <button
          type="button"
          onClick={openForm}
          className="px-4 py-2 rounded-lg border border-dashed border-slate-300 text-sky-600 text-sm font-medium hover:bg-slate-50"
        >
          + Add service
        </button>
      ) : (
        <form onSubmit={submit} className="space-y-3 p-4 rounded-xl border border-slate-200 bg-slate-50/50">
          <h3 className="font-medium text-charcoal">New service</h3>
          {isMaster && (
            <div>
              <label className="block text-xs text-charcoal/60 mb-1">Technician</label>
              <select
                required
                value={form.technicianId}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    technicianId: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white"
              >
                <option value="">Choose technician</option>
                {technicians.map((technician) => (
                  <option key={technician.id} value={technician.id}>
                    {technician.name}
                    {!technician.active ? " (hidden)" : ""}
                    {technician.role === "master" ? " (owner)" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white"
            placeholder="Service name"
          />
          <div>
            <label className="block text-xs text-charcoal/60 mb-1">Category</label>
            {!creatingNewCategory ? (
              <select
                value={form.category}
                onChange={(e) => {
                  if (e.target.value === "__new__") {
                    setCreatingNewCategory(true);
                    setForm((f) => ({ ...f, category: "" }));
                  } else {
                    setForm((f) => ({ ...f, category: e.target.value }));
                  }
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white"
              >
                <option value="nails">Nails</option>
                <option value="lash">Lash Extensions</option>
                <option value="permanent-makeup">Permanent Makeup</option>
                <option value="__new__">+ Create new category</option>
              </select>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white"
                  placeholder="Enter new category name (e.g., Facials, Massage)"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    setCreatingNewCategory(false);
                    setNewCategoryName("");
                    setForm((f) => ({ ...f, category: "nails" }));
                  }}
                  className="text-xs text-charcoal/60 hover:text-charcoal"
                >
                  ← Use existing category
                </button>
              </div>
            )}
          </div>
          <DurationFields
            durationMin={form.durationMin}
            onChange={(durationMin) => setForm((f) => ({ ...f, durationMin }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-charcoal/60 mb-1">Full price (£)</label>
              <NumberField
                min={0}
                step={0.01}
                value={form.price}
                onValueChange={(price) => setForm((f) => ({ ...f, price }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none bg-white"
              />
            </div>
            <DepositField form={form} onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.requiresDeposit}
              onChange={(e) =>
                setForm((f) => ({ ...f, requiresDeposit: e.target.checked }))
              }
              className="w-4 h-4 rounded border-slate-300 text-navy focus:ring-navy/20"
            />
            <span className="text-sm text-charcoal">
              Require a deposit to confirm bookings
            </span>
          </label>
          {!form.requiresDeposit && (
            <p className="text-xs text-charcoal/50 -mt-1">
              No deposit needed — bookings for this service are confirmed instantly.
            </p>
          )}
          {submitError && (
            <p className="text-sm text-red-600">{submitError}</p>
          )}
          <textarea
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            rows={2}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-sky-400 outline-none resize-none bg-white"
            placeholder="Description (optional)"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-navy text-white text-sm font-medium hover:bg-navy-light disabled:opacity-50"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-charcoal text-sm hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
