import type {
  StudioBranding,
  StudioLogo,
  StudioMusicTrack,
  StudioProject,
  StudioTemplatePreset,
} from "./types";

const DB_NAME = "be-beauty-bar-content-studio";
const DB_VERSION = 1;
const STORE_PROJECTS = "projects";
const STORE_PRESETS = "presets";
const STORE_BRAND_KIT = "brand_kit";
const AUTOSAVE_DRAFT_ID = "__autosave_draft__";

export type SavedProjectSummary = {
  id: string;
  name: string;
  templateId: StudioProject["templateId"];
  clipCount: number;
  durationSec: number;
  updatedAt: number;
};

type StoredClip = Omit<StudioProject["clips"][number], "objectUrl">;
type StoredOverlay = Omit<NonNullable<StudioProject["overlays"]>[number], "objectUrl">;
type StoredSticker = Omit<NonNullable<StudioProject["stickers"]>[number], "objectUrl">;
type StoredAudioClip = Omit<NonNullable<StudioProject["audioTracks"]>[number], "objectUrl">;
type StoredMusic = Omit<StudioMusicTrack, "objectUrl">;
type StoredLogo = Omit<StudioLogo, "objectUrl">;

type StoredProjectRecord = Omit<
  StudioProject,
  "clips" | "music" | "logo" | "overlays" | "stickers" | "audioTracks"
> & {
  clips: StoredClip[];
  music: StoredMusic | null;
  logo: StoredLogo | null;
  overlays?: StoredOverlay[];
  stickers?: StoredSticker[];
  audioTracks?: StoredAudioClip[];
};

export type StoredBrandKit = {
  id: "default";
  updatedAt: number;
  branding: StudioBranding;
  logo: StoredLogo | null;
};

function openStudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Local browser storage (IndexedDB) is unavailable."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PRESETS)) {
        db.createObjectStore(STORE_PRESETS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_BRAND_KIT)) {
        db.createObjectStore(STORE_BRAND_KIT, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open local studio storage."));
  });
}

function txPromise<T>(
  db: IDBDatabase,
  storeName: string,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = work(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Storage operation failed."));
  });
}

function stripUrls(project: StudioProject): StoredProjectRecord {
  return {
    ...project,
    updatedAt: Date.now(),
    clips: project.clips.map(({ objectUrl: _u, ...rest }) => rest),
    overlays: (project.overlays ?? []).map(({ objectUrl: _u, ...rest }) => rest),
    stickers: (project.stickers ?? []).map(({ objectUrl: _u, ...rest }) => rest),
    audioTracks: (project.audioTracks ?? []).map(({ objectUrl: _u, ...rest }) => rest),
    music: project.music
      ? (() => {
          const { objectUrl: _u, ...rest } = project.music;
          return rest;
        })()
      : null,
    logo: project.logo
      ? (() => {
          const { objectUrl: _u, ...rest } = project.logo;
          return rest;
        })()
      : null,
  };
}

function hydrateUrls(record: StoredProjectRecord): StudioProject {
  return {
    ...record,
    clips: record.clips.map((clip) => ({
      ...clip,
      objectUrl:
        clip.isPlaceholder || !clip.blob || clip.blob.size === 0
          ? ""
          : URL.createObjectURL(clip.blob),
    })),
    overlays: (record.overlays ?? []).map((ov) => ({
      ...ov,
      objectUrl: URL.createObjectURL(ov.blob),
    })),
    stickers: (record.stickers ?? []).map((st) => ({
      ...st,
      objectUrl: st.blob ? URL.createObjectURL(st.blob) : undefined,
    })),
    audioTracks: (record.audioTracks ?? []).map((aud) => ({
      ...aud,
      objectUrl: URL.createObjectURL(aud.blob),
    })),
    music: record.music
      ? { ...record.music, objectUrl: URL.createObjectURL(record.music.blob) }
      : null,
    logo: record.logo
      ? { ...record.logo, objectUrl: URL.createObjectURL(record.logo.blob) }
      : null,
  };
}

export async function saveStudioProject(project: StudioProject): Promise<void> {
  const db = await openStudioDb();
  try {
    await txPromise(db, STORE_PROJECTS, "readwrite", (s) => s.put(stripUrls(project)));
  } finally {
    db.close();
  }
}

export async function listSavedProjects(): Promise<SavedProjectSummary[]> {
  const db = await openStudioDb();
  try {
    const all = await txPromise<StoredProjectRecord[]>(db, STORE_PROJECTS, "readonly", (s) =>
      s.getAll()
    );
    return (all || [])
      .filter((p) => p.id !== AUTOSAVE_DRAFT_ID)
      .map((p) => ({
        id: p.id,
        name: p.name,
        templateId: p.templateId,
        clipCount: p.clips.length,
        durationSec: p.durationSec,
        updatedAt: p.updatedAt,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } finally {
    db.close();
  }
}

export async function saveStudioDraft(project: StudioProject): Promise<void> {
  const db = await openStudioDb();
  try {
    const record = stripUrls({ ...project, id: AUTOSAVE_DRAFT_ID });
    await txPromise(db, STORE_PROJECTS, "readwrite", (s) => s.put(record));
  } finally {
    db.close();
  }
}

export async function loadStudioDraft(): Promise<{
  project: StudioProject;
  updatedAt: number;
} | null> {
  const db = await openStudioDb();
  try {
    const record = await txPromise<StoredProjectRecord | undefined>(
      db,
      STORE_PROJECTS,
      "readonly",
      (s) => s.get(AUTOSAVE_DRAFT_ID)
    );
    if (!record) return null;
    const hydrated = hydrateUrls({
      ...record,
      id: `proj-${Date.now().toString(36)}`,
    });
    return { project: hydrated, updatedAt: record.updatedAt };
  } finally {
    db.close();
  }
}

export async function clearStudioDraft(): Promise<void> {
  const db = await openStudioDb();
  try {
    await txPromise(db, STORE_PROJECTS, "readwrite", (s) => s.delete(AUTOSAVE_DRAFT_ID));
  } finally {
    db.close();
  }
}

export async function loadSavedProject(id: string): Promise<StudioProject | null> {
  const db = await openStudioDb();
  try {
    const record = await txPromise<StoredProjectRecord | undefined>(
      db,
      STORE_PROJECTS,
      "readonly",
      (s) => s.get(id)
    );
    return record ? hydrateUrls(record) : null;
  } finally {
    db.close();
  }
}

export async function deleteSavedProject(id: string): Promise<void> {
  const db = await openStudioDb();
  try {
    await txPromise(db, STORE_PROJECTS, "readwrite", (s) => s.delete(id));
  } finally {
    db.close();
  }
}

export async function saveTemplatePreset(preset: StudioTemplatePreset): Promise<void> {
  const db = await openStudioDb();
  try {
    await txPromise(db, STORE_PRESETS, "readwrite", (s) => s.put(preset));
  } finally {
    db.close();
  }
}

export async function listTemplatePresets(): Promise<StudioTemplatePreset[]> {
  const db = await openStudioDb();
  try {
    const all = await txPromise<StudioTemplatePreset[]>(db, STORE_PRESETS, "readonly", (s) =>
      s.getAll()
    );
    return (all || []).sort((a, b) => b.createdAt - a.createdAt);
  } finally {
    db.close();
  }
}

export async function deleteTemplatePreset(id: string): Promise<void> {
  const db = await openStudioDb();
  try {
    await txPromise(db, STORE_PRESETS, "readwrite", (s) => s.delete(id));
  } finally {
    db.close();
  }
}

export async function saveBrandKit(branding: StudioBranding, logo: StudioLogo | null): Promise<void> {
  const db = await openStudioDb();
  try {
    const record: StoredBrandKit = {
      id: "default",
      updatedAt: Date.now(),
      branding,
      logo: logo
        ? {
            name: logo.name,
            mimeType: logo.mimeType,
            blob: logo.blob,
            width: logo.width,
            height: logo.height,
          }
        : null,
    };
    await txPromise(db, STORE_BRAND_KIT, "readwrite", (s) => s.put(record));
  } finally {
    db.close();
  }
}

export async function loadBrandKit(): Promise<{
  branding: StudioBranding;
  logo: StudioLogo | null;
} | null> {
  const db = await openStudioDb();
  try {
    const record = await txPromise<StoredBrandKit | undefined>(
      db,
      STORE_BRAND_KIT,
      "readonly",
      (s) => s.get("default")
    );
    if (!record) return null;
    return {
      branding: record.branding,
      logo: record.logo
        ? { ...record.logo, objectUrl: URL.createObjectURL(record.logo.blob) }
        : null,
    };
  } finally {
    db.close();
  }
}
