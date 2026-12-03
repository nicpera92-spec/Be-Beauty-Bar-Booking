"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StudioPreview } from "./StudioPreview";
import {
  detectExportCapabilities,
  exportReelVideo,
  type ExportCapabilities,
} from "@/lib/studio/exporter";
import {
  createClipFromFile,
  createLogoFromFile,
  createMusicFromFile,
} from "@/lib/studio/mediaLoader";
import {
  deleteSavedProject,
  deleteTemplatePreset,
  listSavedProjects,
  listTemplatePresets,
  loadBrandKit,
  loadSavedProject,
  saveBrandKit,
  saveStudioProject,
  saveTemplatePreset,
  type SavedProjectSummary,
} from "@/lib/studio/storage";
import {
  LUXURY_PALETTES,
  STUDIO_TEMPLATES,
  applyTemplateToProject,
  computeTimeline,
  createDefaultProject,
  getTemplateMeta,
} from "@/lib/studio/templates";
import type {
  ColorGrade,
  ExportProgress,
  ExportResolution,
  ExportResult,
  FontStyle,
  LogoPosition,
  MotionIntensity,
  MotionStyle,
  StudioProject,
  StudioServiceOption,
  StudioTemplatePreset,
  TimingMode,
  TransitionStyle,
} from "@/lib/studio/types";

type StudioTab = "media" | "template" | "brand" | "music" | "export";

interface ContentStudioProps {
  services: StudioServiceOption[];
  businessName?: string;
  instagramHandle?: string;
}

const TRANSITION_OPTIONS: { id: TransitionStyle; label: string }[] = [
  { id: "crossfade", label: "Silk Crossfade" },
  { id: "dip-dark", label: "Dip to Obsidian" },
  { id: "dip-gold", label: "Champagne Glow" },
  { id: "wipe-left", label: "Editorial Wipe" },
  { id: "zoom-dissolve", label: "Zoom Dissolve" },
];

const GRADE_OPTIONS: { id: ColorGrade; label: string; hint: string }[] = [
  { id: "midnight-luxe", label: "Midnight Luxe", hint: "Velvety obsidian depth & glow" },
  { id: "warm-champagne", label: "Warm Champagne", hint: "Sunlit golden skin tones" },
  { id: "editorial-contrast", label: "Editorial Matte", hint: "Crisp magazine contrast" },
  { id: "rose-film", label: "Rose Silk", hint: "Delicate blush highlight" },
  { id: "natural", label: "Natural", hint: "True-to-life original colours" },
];

const MOTION_OPTIONS: { id: MotionStyle; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "zoom-in", label: "Zoom In" },
  { id: "zoom-out", label: "Zoom Out" },
  { id: "pan-left", label: "Pan Left" },
  { id: "pan-right", label: "Pan Right" },
  { id: "static", label: "Still" },
];

const TIMING_OPTIONS: { id: TimingMode; label: string; desc: string }[] = [
  { id: "auto", label: "Auto Edit", desc: "Balanced pacing from your clips" },
  { id: "beat-sync", label: "Beat Sync", desc: "Snaps cuts to music tempo (BPM)" },
  { id: "match-music", label: "Match Music", desc: "Matches uploaded track length" },
  { id: "custom", label: "Custom Length", desc: "Set exact duration (5–60s)" },
];

const QUICK_DURATIONS = [9, 15, 24, 30];

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ContentStudio({
  services,
  businessName,
  instagramHandle,
}: ContentStudioProps) {
  const [project, setProject] = useState<StudioProject>(() =>
    createDefaultProject({ brandName: businessName, handle: instagramHandle })
  );
  const [activeTab, setActiveTab] = useState<StudioTab>("media");
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(true);
  const [mobilePreviewLarge, setMobilePreviewLarge] = useState(false);

  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadingMusic, setUploadingMusic] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    type: "ok" | "error" | "info";
    text: string;
  } | null>(null);

  // Saved projects & reusable presets library
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [savedProjects, setSavedProjects] = useState<SavedProjectSummary[]>([]);
  const [savedPresets, setSavedPresets] = useState<StudioTemplatePreset[]>([]);
  const [presetNameInput, setPresetNameInput] = useState("");
  const [savingProject, setSavingProject] = useState(false);
  const [savingBrandKit, setSavingBrandKit] = useState(false);

  // Export state
  const [resolution, setResolution] = useState<ExportResolution>("1080x1920");
  const [capabilities, setCapabilities] = useState<ExportCapabilities | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportResultUrl, setExportResultUrl] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);

  const timeline = useMemo(() => computeTimeline(project), [project]);
  const currentTemplate = useMemo(
    () => getTemplateMeta(project.templateId),
    [project.templateId]
  );

  const showNotice = useCallback((type: "ok" | "error" | "info", text: string) => {
    setStatusNotice({ type, text });
  }, []);

  // Auto-dismiss info/ok notices after 4.5s
  useEffect(() => {
    if (!statusNotice || statusNotice.type === "error") return;
    const t = setTimeout(() => setStatusNotice(null), 4500);
    return () => clearTimeout(t);
  }, [statusNotice]);

  // Load saved Brand Kit, projects, presets, and detect export capabilities on mount
  const refreshLibrary = useCallback(async () => {
    try {
      const [projs, presets] = await Promise.all([
        listSavedProjects(),
        listTemplatePresets(),
      ]);
      setSavedProjects(projs);
      setSavedPresets(presets);
    } catch {
      // IndexedDB unavailable in restricted private browsing
    }
  }, []);

  useEffect(() => {
    let active = true;
    void refreshLibrary();
    void loadBrandKit()
      .then((kit) => {
        if (!active || !kit) return;
        setProject((prev) => ({
          ...prev,
          branding: { ...prev.branding, ...kit.branding },
          logo: kit.logo ?? prev.logo,
        }));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [refreshLibrary]);

  useEffect(() => {
    let active = true;
    void detectExportCapabilities(resolution).then((caps) => {
      if (active) setCapabilities(caps);
    });
    return () => {
      active = false;
    };
  }, [resolution]);

  // Clean up previous export blob URL
  useEffect(() => {
    return () => {
      if (exportResultUrl) URL.revokeObjectURL(exportResultUrl);
    };
  }, [exportResultUrl]);

  // Update helper
  const updateProject = useCallback((updater: (prev: StudioProject) => StudioProject) => {
    setProject((prev) => ({
      ...updater(prev),
      updatedAt: Date.now(),
    }));
  }, []);

  // --- Media handlers ---
  const handleMediaFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter(
      (f) =>
        f.type.startsWith("image/") ||
        f.type.startsWith("video/") ||
        /\.(jpg|jpeg|png|webp|heic|mp4|mov|m4v|webm)$/i.test(f.name)
    );
    if (list.length === 0) {
      showNotice("error", "Please select photo (JPG, PNG, WebP) or video (MP4, MOV) files.");
      return;
    }

    setUploadingMedia(true);
    const added: StudioProject["clips"] = [];
    let failedCount = 0;

    for (const file of list) {
      try {
        const clip = await createClipFromFile(file);
        added.push(clip);
      } catch {
        failedCount++;
      }
    }

    setUploadingMedia(false);
    if (added.length > 0) {
      updateProject((prev) => ({
        ...prev,
        clips: [...prev.clips, ...added],
      }));
      showNotice(
        "ok",
        `Added ${added.length} ${added.length === 1 ? "file" : "files"} to your Reel.${
          failedCount > 0 ? ` (${failedCount} unsupported file skipped.)` : ""
        }`
      );
    } else if (failedCount > 0) {
      showNotice(
        "error",
        "Could not read the selected media. On iPhone, ensure photos are JPG/PNG and videos are MP4/MOV."
      );
    }
  };

  const moveClip = (index: number, delta: -1 | 1) => {
    updateProject((prev) => {
      const next = [...prev.clips];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, clips: next };
    });
  };

  const removeClip = (clipId: string) => {
    updateProject((prev) => {
      const removed = prev.clips.find((c) => c.id === clipId);
      if (removed) URL.revokeObjectURL(removed.objectUrl);
      return { ...prev, clips: prev.clips.filter((c) => c.id !== clipId) };
    });
  };

  const swapBeforeAfter = () => {
    updateProject((prev) => {
      if (prev.clips.length < 2) return prev;
      const next = [...prev.clips];
      [next[0], next[1]] = [next[1], next[0]];
      return { ...prev, clips: next };
    });
    showNotice("info", "Swapped Before and After clips.");
  };

  // --- Logo & Brand Kit handlers ---
  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const logo = await createLogoFromFile(file);
      updateProject((prev) => {
        if (prev.logo?.objectUrl) URL.revokeObjectURL(prev.logo.objectUrl);
        return { ...prev, logo };
      });
      showNotice("ok", "Logo added. Tap 'Save Brand Kit' to reuse it automatically.");
    } catch {
      showNotice("error", "Could not load logo image. Please use PNG, WebP, SVG, or JPG.");
    }
  };

  const handleSaveBrandKit = async () => {
    setSavingBrandKit(true);
    try {
      await saveBrandKit(project.branding, project.logo);
      showNotice("ok", "Brand Kit saved on this device. Future Reels will load your colours & logo automatically.");
    } catch {
      showNotice("error", "Could not save Brand Kit in browser storage.");
    } finally {
      setSavingBrandKit(false);
    }
  };

  // --- Music handlers ---
  const handleMusicFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadingMusic(true);
    try {
      const track = await createMusicFromFile(file);
      updateProject((prev) => {
        if (prev.music?.objectUrl) URL.revokeObjectURL(prev.music.objectUrl);
        return {
          ...prev,
          music: track,
        };
      });
      showNotice(
        "ok",
        `Loaded "${track.name}" (${track.duration.toFixed(0)}s${
          track.detectedBpm ? ` · ~${track.detectedBpm} BPM` : ""
        }).`
      );
    } catch {
      showNotice("error", "Could not decode this audio file. Please try MP3, M4A, or WAV.");
    } finally {
      setUploadingMusic(false);
    }
  };

  const handleRemoveMusic = () => {
    updateProject((prev) => {
      if (prev.music?.objectUrl) URL.revokeObjectURL(prev.music.objectUrl);
      return { ...prev, music: null };
    });
  };

  // --- Service quick-fill (read-only) ---
  const handleFillFromService = (serviceId: string) => {
    const svc = services.find((s) => s.id === serviceId);
    if (!svc) return;
    const price = `£${Number(svc.price).toFixed(0)}`;
    const mins = svc.durationMin;
    const durLabel =
      mins >= 60
        ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""}`
        : `${mins} min`;

    updateProject((prev) => ({
      ...prev,
      name: `${svc.name} Reel`,
      text: {
        ...prev.text,
        eyebrow: (svc.category || prev.branding.brandName || "SIGNATURE TREATMENT").toUpperCase(),
        headline: svc.name,
        subheadline: `${durLabel} tailored studio ritual · Book your appointment online`,
        priceBadge: `${price} · ${durLabel.toUpperCase()}`,
      },
    }));
    showNotice("ok", `Filled Reel copy from "${svc.name}".`);
  };

  // --- Save / Load Projects & Reusable Presets ---
  const handleSaveProject = async () => {
    setSavingProject(true);
    try {
      await saveStudioProject(project);
      await refreshLibrary();
      showNotice("ok", `Saved "${project.name}" locally on this device.`);
    } catch {
      showNotice("error", "Could not save project — browser storage may be full or restricted.");
    } finally {
      setSavingProject(false);
    }
  };

  const handleLoadProject = async (id: string) => {
    try {
      const loaded = await loadSavedProject(id);
      if (!loaded) {
        showNotice("error", "Saved project could not be found.");
        return;
      }
      setProject(loaded);
      setLibraryOpen(false);
      showNotice("ok", `Loaded "${loaded.name}".`);
    } catch {
      showNotice("error", "Failed to load saved project.");
    }
  };

  const handleDeleteProject = async (id: string) => {
    await deleteSavedProject(id).catch(() => {});
    await refreshLibrary();
  };

  const handleSavePreset = async () => {
    const name = presetNameInput.trim() || `${currentTemplate.name} Preset`;
    try {
      await saveTemplatePreset({
        id: `preset-${Date.now().toString(36)}`,
        name,
        createdAt: Date.now(),
        templateId: project.templateId,
        transition: project.transition,
        motionIntensity: project.motionIntensity,
        colorGrade: project.colorGrade,
        timingMode: project.timingMode,
        durationSec: project.durationSec,
        branding: { ...project.branding },
        text: { ...project.text },
      });
      setPresetNameInput("");
      await refreshLibrary();
      showNotice("ok", `Saved reusable preset "${name}".`);
    } catch {
      showNotice("error", "Could not save preset locally.");
    }
  };

  const handleApplyPreset = (preset: StudioTemplatePreset) => {
    updateProject((prev) => ({
      ...prev,
      templateId: preset.templateId,
      transition: preset.transition,
      motionIntensity: preset.motionIntensity,
      colorGrade: preset.colorGrade,
      timingMode: preset.timingMode,
      durationSec: preset.durationSec,
      branding: { ...preset.branding },
      text: { ...prev.text, ...preset.text },
    }));
    setLibraryOpen(false);
    showNotice("ok", `Applied preset "${preset.name}".`);
  };

  const handleDeletePreset = async (id: string) => {
    await deleteTemplatePreset(id).catch(() => {});
    await refreshLibrary();
  };

  const handleNewProject = async () => {
    const fresh = createDefaultProject({ brandName: businessName, handle: instagramHandle });
    const kit = await loadBrandKit().catch(() => null);
    if (kit) {
      fresh.branding = { ...fresh.branding, ...kit.branding };
      fresh.logo = kit.logo;
    }
    setProject(fresh);
    setExportResult(null);
    if (exportResultUrl) {
      URL.revokeObjectURL(exportResultUrl);
      setExportResultUrl(null);
    }
    setActiveTab("media");
    showNotice("info", "Started a fresh Reel project.");
  };

  // --- Export MP4 ---
  const handleStartExport = async () => {
    if (exporting) return;
    if (project.clips.length === 0) {
      showNotice("error", "Please upload at least 1 photo or video before exporting.");
      setActiveTab("media");
      return;
    }

    setExporting(true);
    setExportResult(null);
    if (exportResultUrl) {
      URL.revokeObjectURL(exportResultUrl);
      setExportResultUrl(null);
    }

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportReelVideo({
        project,
        resolution,
        signal: controller.signal,
        onProgress: (p) => setExportProgress(p),
      });
      const url = URL.createObjectURL(result.blob);
      setExportResult(result);
      setExportResultUrl(url);
      showNotice(
        "ok",
        `Exported ${result.width}×${result.height} ${result.fileExtension.toUpperCase()} (${formatBytes(
          result.blob.size
        )}).`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        showNotice("info", "Export cancelled.");
      } else {
        const msg = err instanceof Error ? err.message : "Export failed.";
        showNotice("error", msg);
      }
      setExportProgress(null);
    } finally {
      setExporting(false);
      exportAbortRef.current = null;
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  const handleDownloadExport = () => {
    if (!exportResult || !exportResultUrl) return;
    const a = document.createElement("a");
    a.href = exportResultUrl;
    a.download = exportResult.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleShareExport = async () => {
    if (!exportResult) return;
    const file = new File([exportResult.blob], exportResult.filename, {
      type: exportResult.mimeType,
    });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: project.name,
          text: `${project.branding.brandName} Instagram Reel`,
        });
        return;
      } catch {
        // User dismissed native share sheet
      }
    } else {
      handleDownloadExport();
    }
  };

  const canNativeShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  const tabs: { id: StudioTab; label: string; badge?: string }[] = [
    { id: "media", label: "Media", badge: project.clips.length > 0 ? String(project.clips.length) : undefined },
    { id: "template", label: "Templates" },
    { id: "brand", label: "Text & Brand" },
    { id: "music", label: "Music & Timing", badge: project.music ? "♪" : undefined },
    { id: "export", label: "Export MP4" },
  ];

  return (
    <div className="space-y-5 pb-16">
      {/* Studio Header Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-navy/35 bg-navy/10 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-navy">
              Owner Studio
            </span>
            <span className="text-[11px] text-charcoal/65">
              100% On-Device · Private · Zero Extra Costs
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={project.name}
              onChange={(e) =>
                updateProject((prev) => ({ ...prev, name: e.target.value }))
              }
              aria-label="Project name"
              className="w-full max-w-sm bg-transparent font-serif text-xl sm:text-2xl text-charcoal focus:outline-none border-b border-transparent focus:border-navy/60 pb-0.5"
              placeholder="Untitled Instagram Reel"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLibraryOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-charcoal hover:border-navy/50 transition-colors"
          >
            <svg className="h-3.5 w-3.5 text-navy" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
            Projects &amp; Presets
            {(savedProjects.length > 0 || savedPresets.length > 0) && (
              <span className="rounded-full bg-navy/20 px-1.5 py-0.5 text-[10px] text-navy">
                {savedProjects.length + savedPresets.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleSaveProject}
            disabled={savingProject}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-charcoal hover:border-navy/50 disabled:opacity-50 transition-colors"
          >
            {savingProject ? "Saving…" : "Save Project"}
          </button>

          <button
            type="button"
            onClick={() => void handleNewProject()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-charcoal/65 hover:text-charcoal transition-colors"
          >
            New
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("export")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 transition-opacity"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
            </svg>
            Export MP4
          </button>
        </div>
      </div>

      {/* Inline Toast / Status Banner */}
      {statusNotice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
            statusNotice.type === "error"
              ? "border-red-500/40 bg-red-950/40 text-red-200"
              : statusNotice.type === "ok"
              ? "border-emerald-500/35 bg-emerald-950/35 text-emerald-200"
              : "border-navy/35 bg-navy/10 text-charcoal"
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      {/* Mobile Preview Collapsible Drawer */}
      <div className="sticky top-1 z-40 -mx-1 lg:hidden rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-[0_10px_30px_rgba(0,0,0,0.35)] backdrop-blur-xl">
        <div className="flex w-full items-center justify-between text-xs font-medium text-charcoal">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-navy" />
            Live Preview ({timeline.totalDurationSec.toFixed(1)}s)
          </span>
          <span className="flex items-center gap-1">
            {mobilePreviewOpen && (
              <button
                type="button"
                onClick={() => setMobilePreviewLarge((l) => !l)}
                className="rounded-lg px-2.5 py-1.5 text-charcoal/70 touch-manipulation"
              >
                {mobilePreviewLarge ? "Smaller" : "Larger"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobilePreviewOpen((o) => !o)}
              className="rounded-lg px-2.5 py-1.5 text-charcoal/70 touch-manipulation"
            >
              {mobilePreviewOpen ? "Hide ▲" : "Show ▼"}
            </button>
          </span>
        </div>
        {mobilePreviewOpen && (
          <div className="mt-2">
            {mobilePreviewLarge ? (
              <div className="max-h-[62vh] overflow-y-auto">
                <StudioPreview project={project} compact />
              </div>
            ) : (
              <StudioPreview project={project} mini />
            )}
          </div>
        )}
      </div>

      {/* Main Split Workspace: Controls (Left) + Sticky 9:16 Live Preview (Right on Desktop) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        {/* Left: Step Tabs & Editor Panel */}
        <div className="min-w-0 space-y-4">
          {/* Tab Strip */}
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5">
            {tabs.map((tab, idx) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-all ${
                    active
                      ? "bg-navy text-white shadow-sm"
                      : "text-charcoal/65 hover:bg-white/5 hover:text-charcoal"
                  }`}
                >
                  <span
                    className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${
                      active ? "bg-black/20" : "bg-slate-200/70 text-charcoal/70"
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                        active ? "bg-black/20" : "bg-navy/15 text-navy"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Tab Content Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
            {/* TAB 1: MEDIA */}
            {activeTab === "media" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-xl text-charcoal">
                      Photos &amp; Videos
                    </h2>
                    <p className="text-xs text-charcoal/65 mt-0.5">
                      Upload photos or short clips from your phone or computer. Everything is cropped to 9:16 automatically.
                    </p>
                  </div>
                  {currentTemplate.isBeforeAfter && project.clips.length >= 2 && (
                    <button
                      type="button"
                      onClick={swapBeforeAfter}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-navy/40 bg-navy/10 px-3 py-1.5 text-xs font-medium text-navy hover:bg-navy/20 transition-colors"
                    >
                      ⇄ Swap Before &amp; After
                    </button>
                  )}
                </div>

                {/* Upload Dropzone */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files?.length) {
                      void handleMediaFiles(e.dataTransfer.files);
                    }
                  }}
                  className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center transition-colors hover:border-navy/50"
                >
                  <input
                    ref={mediaInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleMediaFiles(e.target.files);
                        e.target.value = "";
                      }
                    }}
                  />
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-navy/35 bg-navy/10 text-navy">
                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
                    </svg>
                  </div>
                  <p className="text-sm font-medium text-charcoal">
                    {uploadingMedia
                      ? "Loading media on your device…"
                      : "Drop photos & videos here, or tap to choose"}
                  </p>
                  <p className="mt-1 text-xs text-charcoal/65">
                    JPG, PNG, WebP, MP4, MOV · Processed privately on your device
                  </p>
                  <button
                    type="button"
                    disabled={uploadingMedia}
                    onClick={() => mediaInputRef.current?.click()}
                    className="mt-4 rounded-xl bg-navy px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
                  >
                    {uploadingMedia ? "Loading…" : "Upload Photos / Videos"}
                  </button>
                </div>

                {/* Before/After helper banner */}
                {currentTemplate.isBeforeAfter && project.clips.length < 2 && (
                  <div className="rounded-xl border border-navy/30 bg-navy/10 px-4 py-3 text-xs text-charcoal">
                    <strong className="text-navy">{currentTemplate.name}:</strong>{" "}
                    Upload at least 2 clips — Clip #1 will be shown as <strong>Before</strong> and Clip #2 as <strong>After</strong>.
                  </div>
                )}

                {/* Clip List */}
                {project.clips.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-charcoal/65">
                      <span>
                        Clip Sequence ({project.clips.length}{" "}
                        {project.clips.length === 1 ? "clip" : "clips"})
                      </span>
                      <span>Drag order with arrows</span>
                    </div>

                    {project.clips.map((clip, idx) => {
                      const roleBadge = currentTemplate.isBeforeAfter
                        ? idx === 0
                          ? "BEFORE"
                          : idx === 1
                          ? "AFTER"
                          : `CLIP ${idx + 1}`
                        : `CLIP ${idx + 1}`;
                      return (
                        <div
                          key={clip.id}
                          className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center"
                        >
                          {/* Thumbnail */}
                          <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black">
                            {clip.kind === "video" ? (
                              <video
                                src={clip.objectUrl}
                                muted
                                playsInline
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={clip.objectUrl}
                                alt={clip.name}
                                className="h-full w-full object-cover"
                              />
                            )}
                            <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#e6c88a]">
                              {clip.kind === "video" ? "VID" : "IMG"}
                            </span>
                          </div>

                          {/* Clip Details & Per-Clip Controls */}
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-navy/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-navy">
                                {roleBadge}
                              </span>
                              <span className="truncate text-xs font-medium text-charcoal">
                                {clip.name}
                              </span>
                              <span className="text-[11px] text-charcoal/65">
                                {clip.width}×{clip.height}
                                {clip.kind === "video" && clip.sourceDuration > 0
                                  ? ` · ${clip.sourceDuration.toFixed(1)}s`
                                  : ""}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <label className="flex flex-col gap-1 text-[11px] text-charcoal/65">
                                <span>Camera Motion</span>
                                <select
                                  value={clip.motion}
                                  onChange={(e) => {
                                    const motion = e.target.value as MotionStyle;
                                    updateProject((prev) => ({
                                      ...prev,
                                      clips: prev.clips.map((c) =>
                                        c.id === clip.id ? { ...c, motion } : c
                                      ),
                                    }));
                                  }}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-charcoal"
                                >
                                  {MOTION_OPTIONS.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.label}
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="flex flex-col gap-1 text-[11px] text-charcoal/65">
                                <span>Optional Clip Caption</span>
                                <input
                                  type="text"
                                  value={clip.caption ?? ""}
                                  placeholder="e.g. Custom Silk Lash Mapping"
                                  maxLength={60}
                                  onChange={(e) => {
                                    const caption = e.target.value;
                                    updateProject((prev) => ({
                                      ...prev,
                                      clips: prev.clips.map((c) =>
                                        c.id === clip.id ? { ...c, caption } : c
                                      ),
                                    }));
                                  }}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-charcoal"
                                />
                              </label>
                            </div>

                            {clip.kind === "video" && clip.sourceDuration > 2 && (
                              <label className="flex items-center gap-3 text-[11px] text-charcoal/65">
                                <span className="shrink-0">
                                  Start at {clip.trimStart.toFixed(1)}s
                                </span>
                                <input
                                  type="range"
                                  min={0}
                                  max={Math.max(0, clip.sourceDuration - 1)}
                                  step={0.1}
                                  value={clip.trimStart}
                                  onChange={(e) => {
                                    const trimStart = parseFloat(e.target.value);
                                    updateProject((prev) => ({
                                      ...prev,
                                      clips: prev.clips.map((c) =>
                                        c.id === clip.id ? { ...c, trimStart } : c
                                      ),
                                    }));
                                  }}
                                  className="h-1 flex-1 accent-[#d4af68]"
                                />
                              </label>
                            )}
                          </div>

                          {/* Reorder & Remove buttons */}
                          <div className="flex items-center gap-1 self-end sm:self-center">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveClip(idx, -1)}
                              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-charcoal/65 hover:text-charcoal disabled:opacity-30"
                              title="Move up"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={idx === project.clips.length - 1}
                              onClick={() => moveClip(idx, 1)}
                              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-charcoal/65 hover:text-charcoal disabled:opacity-30"
                              title="Move down"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => removeClip(clip.id)}
                              className="rounded-lg border border-red-500/25 px-2 py-1.5 text-xs text-red-300 hover:bg-red-500/15"
                              title="Remove clip"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: TEMPLATES & CINEMATIC EFFECTS */}
            {activeTab === "template" && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-serif text-xl text-charcoal">
                    Luxury Beauty Templates
                  </h2>
                  <p className="text-xs text-charcoal/65 mt-0.5">
                    Pick a curated editorial look — your transitions, typography, and motion adapt automatically.
                  </p>
                </div>

                {/* Template Cards */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {STUDIO_TEMPLATES.map((tpl) => {
                    const selected = project.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          setProject((prev) => applyTemplateToProject(prev, tpl.id))
                        }
                        className={`group flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                          selected
                            ? "border-navy bg-navy/10 ring-1 ring-navy"
                            : "border-slate-200 bg-slate-50 hover:border-navy/45"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="rounded-full border border-white/10 bg-black/30 px-2 py-0.5 text-[10px] uppercase tracking-wider text-navy">
                            {tpl.badge}
                          </span>
                          {/* Palette preview dots */}
                          <div className="flex items-center gap-1">
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-white/20"
                              style={{ backgroundColor: tpl.defaults.backgroundColor }}
                            />
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-white/20"
                              style={{ backgroundColor: tpl.defaults.accentColor }}
                            />
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-white/20"
                              style={{ backgroundColor: tpl.defaults.textColor }}
                            />
                          </div>
                        </div>

                        <p className="mt-2.5 font-serif text-lg text-charcoal">
                          {tpl.name}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-charcoal/65">
                          {tpl.tagline}
                        </p>
                        <span className="mt-2.5 text-[11px] text-navy/90">
                          Recommended: {tpl.recommendedClips}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Transitions & Motion */}
                <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-charcoal">
                      Clip Transition
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {TRANSITION_OPTIONS.map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() =>
                            updateProject((p) => ({ ...p, transition: tr.id }))
                          }
                          className={`rounded-xl border px-3 py-2 text-xs transition-colors ${
                            project.transition === tr.id
                              ? "border-navy bg-navy/15 text-charcoal"
                              : "border-slate-200 bg-slate-50 text-charcoal/65 hover:text-charcoal"
                          }`}
                        >
                          {tr.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-charcoal">
                      Ken Burns Zoom &amp; Pan Intensity
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["subtle", "cinematic", "dynamic"] as MotionIntensity[]).map(
                        (lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() =>
                              updateProject((p) => ({ ...p, motionIntensity: lvl }))
                            }
                            className={`rounded-xl border px-3 py-2 text-xs capitalize transition-colors ${
                              project.motionIntensity === lvl
                                ? "border-navy bg-navy/15 text-charcoal"
                                : "border-slate-200 bg-slate-50 text-charcoal/65 hover:text-charcoal"
                            }`}
                          >
                            {lvl}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>

                {/* Cinematic Colour Grade */}
                <div className="space-y-2 border-t border-slate-200 pt-5">
                  <label className="text-xs font-medium text-charcoal">
                    Cinematic Colour Grade
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {GRADE_OPTIONS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          updateProject((p) => ({ ...p, colorGrade: g.id }))
                        }
                        className={`rounded-xl border p-2.5 text-left transition-colors ${
                          project.colorGrade === g.id
                            ? "border-navy bg-navy/15"
                            : "border-slate-200 bg-slate-50 hover:border-navy/40"
                        }`}
                      >
                        <div className="text-xs font-medium text-charcoal">
                          {g.label}
                        </div>
                        <div className="text-[10px] text-charcoal/65 mt-0.5">
                          {g.hint}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Finishing Touches */}
                <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-5 sm:grid-cols-3">
                  {[
                    {
                      key: "showFrameBorder" as const,
                      label: "Editorial Gold Frame",
                      desc: "Fine luxury border line",
                    },
                    {
                      key: "showShimmer" as const,
                      label: "Gold Shimmer Bokeh",
                      desc: "Soft floating light orbs",
                    },
                    {
                      key: "showOutroCard" as const,
                      label: "Branded Outro Card",
                      desc: "Logo & booking CTA end-card",
                    },
                  ].map((opt) => (
                    <label
                      key={opt.key}
                      className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <input
                        type="checkbox"
                        checked={project.branding[opt.key]}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            branding: {
                              ...p.branding,
                              [opt.key]: e.target.checked,
                            },
                          }))
                        }
                        className="mt-0.5 h-4 w-4 accent-[#d4af68]"
                      />
                      <div>
                        <div className="text-xs font-medium text-charcoal">
                          {opt.label}
                        </div>
                        <div className="text-[10px] text-charcoal/65">
                          {opt.desc}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: TEXT, COLOURS & BRANDING */}
            {activeTab === "brand" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-xl text-charcoal">
                      Text, Logo &amp; Branding
                    </h2>
                    <p className="text-xs text-charcoal/65 mt-0.5">
                      Customise your typography, colours, and salon logo.
                    </p>
                  </div>

                  {services.length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handleFillFromService(e.target.value);
                          e.target.value = "";
                        }
                      }}
                      className="rounded-xl border border-navy/40 bg-navy/10 px-3 py-2 text-xs font-medium text-navy"
                    >
                      <option value="">✦ Fill text from Salon Service…</option>
                      {services.map((s) => (
                        <option key={s.id} value={s.id} className="bg-[#18131b] text-[#f5efe6]">
                          {s.name} — £{Number(s.price).toFixed(0)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Text Overlays */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs">
                    <span className="text-charcoal/65">Eyebrow / Category</span>
                    <input
                      type="text"
                      value={project.text.eyebrow}
                      maxLength={40}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          text: { ...p.text, eyebrow: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-charcoal"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="text-charcoal/65">Price / Offer Pill (Optional)</span>
                    <input
                      type="text"
                      value={project.text.priceBadge}
                      maxLength={32}
                      placeholder="e.g. FROM £65 · 90 MIN"
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          text: { ...p.text, priceBadge: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-charcoal"
                    />
                  </label>

                  <label className="space-y-1 text-xs sm:col-span-2">
                    <span className="text-charcoal/65">Headline</span>
                    <input
                      type="text"
                      value={project.text.headline}
                      maxLength={65}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          text: { ...p.text, headline: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-charcoal"
                    />
                  </label>

                  <label className="space-y-1 text-xs sm:col-span-2">
                    <span className="text-charcoal/65">Subheadline</span>
                    <input
                      type="text"
                      value={project.text.subheadline}
                      maxLength={90}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          text: { ...p.text, subheadline: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-charcoal"
                    />
                  </label>

                  <label className="space-y-1 text-xs sm:col-span-2">
                    <span className="text-charcoal/65">Call-To-Action (Outro &amp; Footer)</span>
                    <input
                      type="text"
                      value={project.text.ctaText}
                      maxLength={50}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          text: { ...p.text, ctaText: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-charcoal"
                    />
                  </label>

                  {currentTemplate.isBeforeAfter && (
                    <>
                      <label className="space-y-1 text-xs">
                        <span className="text-charcoal/65">Before Badge Text</span>
                        <input
                          type="text"
                          value={project.text.beforeLabel}
                          maxLength={20}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              text: { ...p.text, beforeLabel: e.target.value },
                            }))
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-charcoal"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="text-charcoal/65">After Badge Text</span>
                        <input
                          type="text"
                          value={project.text.afterLabel}
                          maxLength={20}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              text: { ...p.text, afterLabel: e.target.value },
                            }))
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-charcoal"
                        />
                      </label>
                    </>
                  )}
                </div>

                {/* Luxury Colour Palettes */}
                <div className="space-y-3 border-t border-slate-200 pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-charcoal">
                      Colour Palette
                    </span>
                    <span className="text-[11px] text-charcoal/65">
                      Tap a preset or pick exact hex colours
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {LUXURY_PALETTES.map((pal) => (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() =>
                          updateProject((p) => ({
                            ...p,
                            branding: {
                              ...p.branding,
                              backgroundColor: pal.backgroundColor,
                              textColor: pal.textColor,
                              accentColor: pal.accentColor,
                            },
                          }))
                        }
                        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-charcoal hover:border-navy/60 transition-colors"
                      >
                        <span className="flex items-center -space-x-1">
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-white/25"
                            style={{ backgroundColor: pal.backgroundColor }}
                          />
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-white/25"
                            style={{ backgroundColor: pal.accentColor }}
                          />
                        </span>
                        <span>{pal.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    {(
                      [
                        ["backgroundColor", "Backdrop"],
                        ["accentColor", "Gold / Accent"],
                        ["textColor", "Typography"],
                      ] as const
                    ).map(([field, label]) => (
                      <label
                        key={field}
                        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs"
                      >
                        <input
                          type="color"
                          value={project.branding[field]}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              branding: { ...p.branding, [field]: e.target.value },
                            }))
                          }
                          className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent"
                        />
                        <span className="truncate text-[11px] text-charcoal/65">
                          {label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Typography & Brand Identity */}
                <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-5 sm:grid-cols-3">
                  <label className="space-y-1 text-xs">
                    <span className="text-charcoal/65">Font Style</span>
                    <select
                      value={project.branding.fontStyle}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          branding: {
                            ...p.branding,
                            fontStyle: e.target.value as FontStyle,
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-charcoal"
                    >
                      <option value="editorial">Editorial Serif</option>
                      <option value="modern">Modern Minimal Sans</option>
                      <option value="classic">Classic Serif</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="text-charcoal/65">Salon Name</span>
                    <input
                      type="text"
                      value={project.branding.brandName}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          branding: { ...p.branding, brandName: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-charcoal"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="text-charcoal/65">Instagram Handle</span>
                    <input
                      type="text"
                      value={project.branding.handle}
                      placeholder="@bebeautybar"
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          branding: {
                            ...p.branding,
                            handle: e.target.value,
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-charcoal"
                    />
                  </label>
                </div>

                {/* Logo Upload & Positioning */}
                <div className="space-y-3 border-t border-slate-200 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-medium text-charcoal">
                        Salon Logo Watermark
                      </span>
                      <p className="text-[11px] text-charcoal/65">
                        Transparent PNG looks cleanest over video.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleLogoFile(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-charcoal hover:border-navy/50"
                      >
                        {project.logo ? "Replace Logo" : "Upload Logo"}
                      </button>
                      {project.logo && (
                        <button
                          type="button"
                          onClick={() =>
                            updateProject((p) => {
                              if (p.logo?.objectUrl) URL.revokeObjectURL(p.logo.objectUrl);
                              return { ...p, logo: null };
                            })
                          }
                          className="rounded-xl border border-red-500/30 px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-500/10"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {project.logo && (
                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
                      <label className="space-y-1 text-[11px] text-charcoal/65">
                        <span>Position</span>
                        <select
                          value={project.branding.logoPosition}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              branding: {
                                ...p.branding,
                                logoPosition: e.target.value as LogoPosition,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-charcoal"
                        >
                          <option value="top">Top Center</option>
                          <option value="bottom">Bottom Center</option>
                          <option value="watermark">Subtle Corner Watermark</option>
                          <option value="endcard">Outro Card Only</option>
                          <option value="hidden">Hidden</option>
                        </select>
                      </label>

                      <label className="space-y-1 text-[11px] text-charcoal/65">
                        <span>Size ({Math.round(project.branding.logoScale * 100)}%)</span>
                        <input
                          type="range"
                          min={0.55}
                          max={1.55}
                          step={0.05}
                          value={project.branding.logoScale}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              branding: {
                                ...p.branding,
                                logoScale: parseFloat(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-[#d4af68]"
                        />
                      </label>

                      <label className="space-y-1 text-[11px] text-charcoal/65">
                        <span>Opacity ({Math.round(project.branding.logoOpacity * 100)}%)</span>
                        <input
                          type="range"
                          min={0.25}
                          max={1}
                          step={0.05}
                          value={project.branding.logoOpacity}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              branding: {
                                ...p.branding,
                                logoOpacity: parseFloat(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-[#d4af68]"
                        />
                      </label>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingBrandKit}
                      onClick={() => void handleSaveBrandKit()}
                      className="rounded-xl border border-navy/40 bg-navy/10 px-3.5 py-2 text-xs font-medium text-navy hover:bg-navy/20 disabled:opacity-50"
                    >
                      {savingBrandKit ? "Saving Brand Kit…" : "Save as Default Brand Kit"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: MUSIC & AUTOMATIC TIMING */}
            {activeTab === "music" && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-serif text-xl text-charcoal">
                    Music &amp; Automatic Timing
                  </h2>
                  <p className="text-xs text-charcoal/65 mt-0.5">
                    Upload your own royalty-free track (or export silent to use trending Instagram audio directly in the Reels app).
                  </p>
                </div>

                {/* Music Upload Box */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-charcoal">
                        {project.music ? project.music.name : "Background Soundtrack"}
                      </p>
                      <p className="text-[11px] text-charcoal/65 mt-0.5">
                        {project.music
                          ? `${project.music.duration.toFixed(1)}s${
                              project.music.detectedBpm
                                ? ` · Detected ~${project.music.detectedBpm} BPM`
                                : ""
                            }`
                          : "MP3, M4A, or WAV · Mixed locally in studio-quality AAC"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={musicInputRef}
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleMusicFile(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        disabled={uploadingMusic}
                        onClick={() => musicInputRef.current?.click()}
                        className="rounded-xl bg-navy px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {uploadingMusic
                          ? "Analysing Audio…"
                          : project.music
                          ? "Change Track"
                          : "Upload Music"}
                      </button>
                      {project.music && (
                        <button
                          type="button"
                          onClick={handleRemoveMusic}
                          className="rounded-xl border border-red-500/30 px-2.5 py-2 text-xs text-red-300 hover:bg-red-500/10"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {project.music && (
                    <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-3 sm:grid-cols-2">
                      <label className="space-y-1 text-[11px] text-charcoal/65">
                        <span>
                          Music Volume ({Math.round(project.music.volume * 100)}%)
                        </span>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={project.music.volume}
                          onChange={(e) => {
                            const volume = parseFloat(e.target.value);
                            updateProject((p) =>
                              p.music ? { ...p, music: { ...p.music, volume } } : p
                            );
                          }}
                          className="w-full accent-[#d4af68]"
                        />
                      </label>

                      <label className="space-y-1 text-[11px] text-charcoal/65">
                        <span>
                          Start Track At ({project.music.startOffset.toFixed(1)}s)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, project.music.duration - 2)}
                          step={0.5}
                          value={project.music.startOffset}
                          onChange={(e) => {
                            const startOffset = parseFloat(e.target.value);
                            updateProject((p) =>
                              p.music
                                ? { ...p, music: { ...p.music, startOffset } }
                                : p
                            );
                          }}
                          className="w-full accent-[#d4af68]"
                        />
                      </label>

                      <label className="space-y-1 text-[11px] text-charcoal/65">
                        <span>Fade In ({project.music.fadeInSec.toFixed(1)}s)</span>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.2}
                          value={project.music.fadeInSec}
                          onChange={(e) => {
                            const fadeInSec = parseFloat(e.target.value);
                            updateProject((p) =>
                              p.music ? { ...p, music: { ...p.music, fadeInSec } } : p
                            );
                          }}
                          className="w-full accent-[#d4af68]"
                        />
                      </label>

                      <label className="space-y-1 text-[11px] text-charcoal/65">
                        <span>Fade Out ({project.music.fadeOutSec.toFixed(1)}s)</span>
                        <input
                          type="range"
                          min={0}
                          max={4}
                          step={0.2}
                          value={project.music.fadeOutSec}
                          onChange={(e) => {
                            const fadeOutSec = parseFloat(e.target.value);
                            updateProject((p) =>
                              p.music ? { ...p, music: { ...p.music, fadeOutSec } } : p
                            );
                          }}
                          className="w-full accent-[#d4af68]"
                        />
                      </label>
                    </div>
                  )}

                  <label className="flex cursor-pointer items-center gap-2.5 border-t border-white/10 pt-3 text-xs text-charcoal">
                    <input
                      type="checkbox"
                      checked={project.keepClipAudio}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          keepClipAudio: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-[#d4af68]"
                    />
                    <span>Keep original audio from uploaded video clips</span>
                  </label>
                </div>

                {/* Timing & Duration Controls */}
                <div className="space-y-3 border-t border-slate-200 pt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-charcoal">
                      Automatic Timing Mode
                    </span>
                    <span className="rounded-full bg-navy/15 px-2.5 py-0.5 text-xs font-semibold text-navy">
                      Total: {timeline.totalDurationSec.toFixed(1)}s
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {TIMING_OPTIONS.map((t) => {
                      const active = project.timingMode === t.id;
                      const needsMusic =
                        (t.id === "match-music" || t.id === "beat-sync") &&
                        !project.music;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() =>
                            updateProject((p) => ({ ...p, timingMode: t.id }))
                          }
                          className={`rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? "border-navy bg-navy/15"
                              : "border-slate-200 bg-slate-50 hover:border-navy/40"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-charcoal">
                              {t.label}
                            </span>
                            {needsMusic && (
                              <span className="text-[10px] text-charcoal/65">
                                Add music
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-charcoal/65">
                            {t.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Adjustable Duration Slider + Quick Reels Presets */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-charcoal">
                        Target Video Duration
                      </span>
                      <div className="flex items-center gap-1.5">
                        {QUICK_DURATIONS.map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              updateProject((p) => ({
                                ...p,
                                timingMode: "custom",
                                durationSec: sec,
                              }))
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              project.timingMode === "custom" &&
                              project.durationSec === sec
                                ? "border-navy bg-navy/20 text-navy"
                                : "border-slate-200 text-charcoal/65 hover:text-charcoal"
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={5}
                        max={60}
                        step={1}
                        value={Math.round(timeline.totalDurationSec)}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          updateProject((p) => ({
                            ...p,
                            timingMode: "custom",
                            durationSec: val,
                          }));
                        }}
                        className="h-1.5 flex-1 accent-[#d4af68]"
                      />
                      <span className="w-12 text-right font-mono text-xs text-charcoal">
                        {Math.round(timeline.totalDurationSec)}s
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: EXPORT MP4 & REUSABLE PRESETS */}
            {activeTab === "export" && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-serif text-xl text-charcoal">
                    Export Instagram Reel (MP4)
                  </h2>
                  <p className="text-xs text-charcoal/65 mt-0.5">
                    Renders directly on your device into a vertical Instagram Reels video — zero watermarks, zero hosting or API fees.
                  </p>
                </div>

                {/* Device Capability Status */}
                {capabilities && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                    <span
                      className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                        capabilities.preferredEngine === "webcodecs-mp4" ||
                        capabilities.preferredEngine === "mediarecorder-mp4"
                          ? "bg-emerald-400"
                          : "bg-amber-400"
                      }`}
                    />
                    <div>
                      <p className="font-medium text-charcoal">
                        {capabilities.summary}
                      </p>
                      <p className="mt-0.5 text-[11px] text-charcoal/65">
                        Summary: {project.clips.length} clip
                        {project.clips.length === 1 ? "" : "s"} ·{" "}
                        {timeline.totalDurationSec.toFixed(1)}s · 30 fps ·{" "}
                        {project.music ? "Includes music" : "Silent (add Instagram audio in-app)"}
                      </p>
                    </div>
                  </div>
                )}

                {/* Resolution Selector */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={() => setResolution("1080x1920")}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      resolution === "1080x1920"
                        ? "border-navy bg-navy/15"
                        : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-charcoal">
                        1080 × 1920 Full HD
                      </span>
                      <span className="rounded bg-navy/20 px-1.5 py-0.5 text-[10px] font-semibold text-navy">
                        Instagram Standard
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-charcoal/65">
                      Crisp native Reels resolution (H.264 MP4). Recommended for publishing.
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={exporting}
                    onClick={() => setResolution("720x1280")}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      resolution === "720x1280"
                        ? "border-navy bg-navy/15"
                        : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-charcoal">
                        720 × 1280 Fast Mobile
                      </span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-charcoal/65">
                        Lighter / Faster
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-charcoal/65">
                      Quicker rendering and smaller file size for older phones or long clips.
                    </p>
                  </button>
                </div>

                {/* Export Trigger / Progress Bar */}
                {!exporting ? (
                  <button
                    type="button"
                    onClick={() => void handleStartExport()}
                    disabled={project.clips.length === 0}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-navy px-5 py-3.5 text-sm font-semibold text-white shadow-lg hover:opacity-90 disabled:opacity-40 transition-opacity"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
                    </svg>
                    Generate {resolution === "1080x1920" ? "1080 × 1920" : "720 × 1280"} MP4 Reel
                  </button>
                ) : (
                  <div className="rounded-2xl border border-navy/40 bg-slate-50 p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-charcoal">
                        {exportProgress?.message || "Rendering your Reel…"}
                      </span>
                      <span className="font-mono text-navy">
                        {exportProgress?.percent ?? 0}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-navy transition-all duration-200"
                        style={{ width: `${exportProgress?.percent ?? 5}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-charcoal/65">
                      <span>Keep this tab open until rendering completes.</span>
                      <button
                        type="button"
                        onClick={handleCancelExport}
                        className="text-red-300 hover:underline"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Exported Video Result Card */}
                {exportResult && exportResultUrl && (
                  <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/20 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-emerald-200">
                          Reel Exported Successfully
                        </p>
                        <p className="text-xs text-emerald-200/75">
                          {exportResult.filename} · {exportResult.width}×{exportResult.height} ·{" "}
                          {exportResult.durationSec.toFixed(1)}s ·{" "}
                          {formatBytes(exportResult.blob.size)}
                        </p>
                      </div>
                      <span className="rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
                        {exportResult.fileExtension.toUpperCase()}
                      </span>
                    </div>

                    {exportResult.warning && (
                      <p className="rounded-xl border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                        {exportResult.warning}
                      </p>
                    )}

                    <div className="flex justify-center">
                      <video
                        src={exportResultUrl}
                        controls
                        playsInline
                        className="max-h-[340px] rounded-xl border border-white/15 bg-black"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={handleDownloadExport}
                        className="flex-1 rounded-xl bg-navy px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90"
                      >
                        Download {exportResult.fileExtension.toUpperCase()}
                      </button>
                      {canNativeShare && (
                        <button
                          type="button"
                          onClick={() => void handleShareExport()}
                          className="flex-1 rounded-xl border border-navy/50 bg-navy/15 px-4 py-2.5 text-xs font-semibold text-navy hover:bg-navy/25"
                        >
                          Share / Save to Photos
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Save Style as Reusable Template Preset */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div>
                    <p className="text-xs font-medium text-charcoal">
                      Save Current Style as Reusable Template
                    </p>
                    <p className="text-[11px] text-charcoal/65">
                      Stores your template, colours, transitions, text layout &amp; duration so you can recreate this style in one tap next week.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={presetNameInput}
                      onChange={(e) => setPresetNameInput(e.target.value)}
                      placeholder={`e.g. Signature Lash Reveal`}
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-charcoal"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSavePreset()}
                      className="rounded-xl border border-navy/45 bg-navy/15 px-4 py-2 text-xs font-medium text-navy hover:bg-navy/25"
                    >
                      Save Reusable Preset
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Sticky Desktop Live 9:16 Preview */}
        <div className="hidden lg:block lg:sticky lg:top-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <StudioPreview project={project} />
          </div>
        </div>
      </div>

      {/* Saved Projects & Reusable Presets Modal */}
      {libraryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-serif text-xl text-charcoal">
                  Saved Projects &amp; Reusable Presets
                </h3>
                <p className="text-xs text-charcoal/65">
                  Stored privately in this browser — zero cloud storage costs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLibraryOpen(false)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-charcoal/65 hover:text-charcoal"
              >
                Close
              </button>
            </div>

            {/* Saved Projects */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-navy">
                Saved Reel Projects ({savedProjects.length})
              </h4>
              {savedProjects.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-charcoal/65">
                  No saved projects yet. Tap &ldquo;Save Project&rdquo; in the top bar to keep your work on this device.
                </p>
              ) : (
                <div className="space-y-2">
                  {savedProjects.map((sp) => (
                    <div
                      key={sp.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-charcoal">
                          {sp.name}
                        </p>
                        <p className="text-[11px] text-charcoal/65">
                          {sp.clipCount} clip{sp.clipCount === 1 ? "" : "s"} ·{" "}
                          {Math.round(sp.durationSec)}s · Saved{" "}
                          {new Date(sp.updatedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleLoadProject(sp.id)}
                          className="rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProject(sp.id)}
                          className="rounded-lg border border-red-500/30 px-2 py-1.5 text-xs text-red-300 hover:bg-red-500/10"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Reusable Presets */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-navy">
                Reusable Style Presets ({savedPresets.length})
              </h4>
              {savedPresets.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-charcoal/65">
                  No custom presets yet. Create one in the Export tab to reuse your favourite colours, typography, and transitions.
                </p>
              ) : (
                <div className="space-y-2">
                  {savedPresets.map((pr) => (
                    <div
                      key={pr.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-charcoal">
                          {pr.name}
                        </p>
                        <p className="text-[11px] text-charcoal/65">
                          {getTemplateMeta(pr.templateId).name} · {pr.transition}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleApplyPreset(pr)}
                          className="rounded-lg border border-navy/45 bg-navy/15 px-3 py-1.5 text-xs font-medium text-navy"
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePreset(pr.id)}
                          className="rounded-lg border border-red-500/30 px-2 py-1.5 text-xs text-red-300 hover:bg-red-500/10"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
