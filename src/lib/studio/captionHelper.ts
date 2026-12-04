import type { StudioServiceOption } from "./types";

export type SalonServiceCategoryId =
  | "nails"
  | "lashes"
  | "brows"
  | "pmu"
  | "facial"
  | "general";

export type CaptionToneId = "luxury" | "warm" | "punchy";

export const SALON_SERVICE_CATEGORIES: Array<{
  id: SalonServiceCategoryId;
  label: string;
}> = [
  { id: "nails", label: "Nails & BIAB" },
  { id: "lashes", label: "Lashes" },
  { id: "brows", label: "Brows" },
  { id: "pmu", label: "Permanent Makeup" },
  { id: "facial", label: "Skin & Glow" },
  { id: "general", label: "Salon / General" },
];

export const CAPTION_TONES: Array<{ id: CaptionToneId; label: string }> = [
  { id: "luxury", label: "Luxury" },
  { id: "warm", label: "Warm & Friendly" },
  { id: "punchy", label: "Short & Punchy" },
];

/**
 * Extracts a clean town/city name from a UK salon address (e.g. "33 Castle St, Swansea SA1 1HZ" -> "Swansea").
 */
export function extractLocationFromAddress(address?: string | null): string {
  const raw = (address || "").trim();
  if (!raw) return "Swansea";
  // Strip UK postcodes like SA1 1HZ, CF10 1AA, SW1A 1AA
  const withoutPostcode = raw
    .replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi, "")
    .replace(/\b(UK|United Kingdom|Wales)\b/gi, "")
    .trim();
  const parts = withoutPostcode
    .split(/[,\n]+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2 && !/^\d/.test(p));
  if (parts.length > 0) {
    return parts[parts.length - 1];
  }
  return "Swansea";
}

/**
 * Infers the best beauty category from a salon service name/category.
 */
export function inferServiceCategory(
  service?: Pick<StudioServiceOption, "name" | "category"> | null
): SalonServiceCategoryId {
  if (!service) return "general";
  const hay = `${service.name} ${service.category}`.toLowerCase();
  if (/(biab|nail|gel|manicure|pedicure|acrylic|french|builder|polish|shellac)/.test(hay)) {
    return "nails";
  }
  if (/(lash|russian|classic|hybrid|volume|lvl|lift)/.test(hay)) {
    return "lashes";
  }
  if (/(brow|lamination|tint|wax|hd brow|sculpt)/.test(hay)) {
    return "brows";
  }
  if (/(pmu|permanent|microblading|lip blush|powder brow|ombre|liner|tattoo)/.test(hay)) {
    return "pmu";
  }
  if (/(facial|skin|dermaplan|peel|glow|microneedl)/.test(hay)) {
    return "facial";
  }
  return "general";
}

function toHashtagToken(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]+/g, "").trim();
}

const HOOKS: Record<SalonServiceCategoryId, Record<CaptionToneId, string[]>> = {
  nails: {
    luxury: [
      "Clean cuticles, glass-like shine, and a finish that lasts.",
      "Fresh set energy — tailored shape and effortless gloss.",
    ],
    warm: [
      "There’s nothing quite like walking out with a fresh set.",
      "Fresh nails, instant mood lift. Which shade are you picking next?",
    ],
    punchy: [
      "Fresh set check. Glossy, clean, done right.",
      "New nails, zero skips.",
    ],
  },
  lashes: {
    luxury: [
      "Wake up ready — custom-mapped lashes crafted for your eye shape.",
      "Feather-light fullness with a seamless lash line.",
    ],
    warm: [
      "No mascara needed all week. Soft, fluttery, and totally bespoke.",
      "Obsessed with how effortlessly these frame the eyes.",
    ],
    punchy: [
      "Wake up made up. Custom lash set.",
      "Lash game: effortless.",
    ],
  },
  brows: {
    luxury: [
      "Structured, lifted, and balanced to frame your features naturally.",
      "Precision brow styling — soft definition without the heavy look.",
    ],
    warm: [
      "Good brows really do change everything. Soft, fluffy, and low-maintenance.",
      "Freshly sculpted brows ready for the week ahead.",
    ],
    punchy: [
      "Brows lifted, shaped, sorted.",
      "Clean arches. Instant lift.",
    ],
  },
  pmu: {
    luxury: [
      "Soft, healed-natural permanent makeup designed around your features.",
      "Bespoke pigment, gentle precision, and mornings made effortless.",
    ],
    warm: [
      "Imagine cutting your morning routine in half with soft, natural-looking results.",
      "Tailored to your skin tone and style — subtle, timeless confidence.",
    ],
    punchy: [
      "Effortless beauty that stays put.",
      "Wake up ready every single morning.",
    ],
  },
  facial: {
    luxury: [
      "Luminous, calm, hydrated skin — luxury care from start to finish.",
      "That post-treatment radiance you can see straight away.",
    ],
    warm: [
      "A little quiet time for your skin goes a long way.",
      "Fresh, hydrated, glowing — your skin deserves this.",
    ],
    punchy: [
      "Glass-skin glow, unlocked.",
      "Hydrated, calm, glowing.",
    ],
  },
  general: {
    luxury: [
      "Effortless luxury, tailored to every detail.",
      "Quiet luxury beauty crafted just for you.",
    ],
    warm: [
      "A fresh appointment always feels good. Loved creating this look today.",
      "Your little slice of pampering is waiting for you.",
    ],
    punchy: [
      "Fresh look, salon finish.",
      "Booked, pampered, glowing.",
    ],
  },
};

const CTAS: Record<CaptionToneId, string[]> = {
  luxury: [
    "Reserve your appointment online via the link in bio or at {url}.",
    "Appointments are open — book directly at {url}.",
  ],
  warm: [
    "Ready for your next treat? Book your slot anytime at {url}.",
    "Fancy this for your next visit? Tap the link in bio or head to {url}.",
  ],
  punchy: [
    "Book your spot in 30 seconds: {url}",
    "Spaces filling fast — book at {url}",
  ],
};

const CATEGORY_TAGS: Record<SalonServiceCategoryId, string[]> = {
  nails: ["BIABNails", "GelManicure", "NailInspo", "CleanGirlNails", "LuxuryNails"],
  lashes: ["LashExtensions", "LashArtist", "WispyLashes", "LashInspo", "RussianLashes"],
  brows: ["BrowLamination", "BrowSculpt", "FluffyBrows", "BrowGoals", "BrowArtist"],
  pmu: ["PermanentMakeup", "PMUArtist", "NaturalPMU", "LipBlush", "PowderBrows"],
  facial: ["GlowSkin", "FacialTreatment", "SkinCareSalon", "GlassSkin", "SelfCare"],
  general: ["BeautySalon", "LuxuryBeauty", "SalonReel", "BeautyTransformation", "SelfCare"],
};

export type GeneratedSocialPack = {
  hook: string;
  cta: string;
  caption: string;
  hashtags: string[];
  fullPost: string;
};

export function generateSalonSocialPack(opts: {
  category: SalonServiceCategoryId;
  service?: Pick<StudioServiceOption, "name" | "category" | "price" | "durationMin"> | null;
  tone: CaptionToneId;
  location: string;
  brandName: string;
  bookingUrl: string;
  handle?: string;
  customNote?: string;
  includeCta?: boolean;
  includeHashtags?: boolean;
  isBeforeAfter?: boolean;
  variantIndex?: number;
}): GeneratedSocialPack {
  const v = Math.abs(opts.variantIndex ?? 0);
  const hooks = HOOKS[opts.category]?.[opts.tone] ?? HOOKS.general.luxury;
  const baseHook = hooks[v % hooks.length];
  const hook = opts.isBeforeAfter ? `Before → After. ${baseHook}` : baseHook;

  const cleanUrl = (opts.bookingUrl || "bbbar.co.uk").trim().replace(/^https?:\/\//i, "");
  const ctas = CTAS[opts.tone] ?? CTAS.luxury;
  const cta = ctas[v % ctas.length].replace("{url}", cleanUrl);

  const detailsLine = opts.service
    ? `${opts.service.name}${opts.service.durationMin > 0 ? ` · ${opts.service.durationMin} mins` : ""}${
        opts.service.price > 0 ? ` · £${opts.service.price.toFixed(0)}` : ""
      }`
    : "";
  const noteLine = opts.customNote?.trim() || "";

  const locClean = (opts.location || "Swansea").trim();
  const locToken = toHashtagToken(locClean);
  const brandToken = toHashtagToken(opts.brandName || "BeBeautyBar");

  const localSuffixByCat: Record<SalonServiceCategoryId, string[]> = {
    nails: [`${locToken}Nails`, `${locToken}BIAB`, `${locToken}Beauty`],
    lashes: [`${locToken}Lashes`, `${locToken}LashTech`, `${locToken}Beauty`],
    brows: [`${locToken}Brows`, `${locToken}BrowArtist`, `${locToken}Beauty`],
    pmu: [`${locToken}PMU`, `${locToken}PermanentMakeup`, `${locToken}Beauty`],
    facial: [`${locToken}Facials`, `${locToken}SkinClinic`, `${locToken}Beauty`],
    general: [`${locToken}Beauty`, `${locToken}Salon`, `SouthWalesBeauty`],
  };

  const rawTags = [
    brandToken,
    ...(locToken ? localSuffixByCat[opts.category] : []),
    ...CATEGORY_TAGS[opts.category],
    ...(opts.isBeforeAfter ? ["BeforeAndAfter", "BeautyReveal"] : []),
  ].filter(Boolean);

  const seen = new Set<string>();
  const hashtags: string[] = [];
  for (const tag of rawTags) {
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    hashtags.push(`#${tag}`);
    if (hashtags.length >= 10) break;
  }

  const handleLine = opts.handle?.trim() ? `${opts.handle.trim()} · ${locClean}` : locClean;
  const captionLines = [
    hook,
    detailsLine,
    noteLine,
    opts.includeCta !== false ? cta : "",
    handleLine,
  ].filter(Boolean);
  const caption = captionLines.join("\n\n");
  const fullPost =
    opts.includeHashtags !== false && hashtags.length > 0
      ? `${caption}\n\n${hashtags.join(" ")}`
      : caption;

  return {
    hook,
    cta,
    caption,
    hashtags,
    fullPost,
  };
}
