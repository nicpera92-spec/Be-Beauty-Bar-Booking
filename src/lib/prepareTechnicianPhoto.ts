import { TECHNICIAN_PHOTO_MAX_EDGE } from "@/lib/technicianPhoto";

/** Square-crop and shrink a chosen photo so it stays small enough to store and show. */
export async function prepareTechnicianPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") && file.type !== "") {
    throw new Error("Please choose a photo (JPG, PNG or similar).");
  }
  if (file.size > 12_000_000) {
    throw new Error("That photo is too large. Please choose a smaller picture.");
  }

  const bitmap = await loadImageBitmap(file);
  const edge = Math.min(bitmap.width, bitmap.height);
  if (edge < 32) {
    bitmap.close?.();
    throw new Error("That photo is too small. Please choose a clearer picture.");
  }

  const size = Math.min(TECHNICIAN_PHOTO_MAX_EDGE, edge);
  const sx = Math.round((bitmap.width - edge) / 2);
  const sy = Math.round((bitmap.height - edge) / 2);

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close?.();
    throw new Error("Could not prepare that photo. Please try another picture.");
  }
  ctx.drawImage(bitmap, sx, sy, edge, edge, 0, 0, size, size);
  bitmap.close?.();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.86)
  );
  if (!blob) {
    throw new Error("Could not prepare that photo. Please try another picture.");
  }
  return blob;
}

async function loadImageBitmap(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Could not read that photo."));
        img.src = url;
      });
      return await createImageBitmap(image);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}
