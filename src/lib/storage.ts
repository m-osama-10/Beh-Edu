/**
 * Unified Storage Layer — dual mode
 *
 * Mode "r2":    Cloudflare R2 with presigned URLs (production).
 *               Activated automatically when R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY are set.
 * Mode "local": Local disk storage under .data/uploads served through
 *               /api/storage/put (write) and /api/files (read) API routes.
 *               Perfect for preview/demo — zero external dependencies.
 *
 * Both modes expose the same interface, so the rest of the app never
 * needs to know which mode is active.
 */
import path from "path";
import fs from "fs/promises";
import { getPresignedUploadUrl, getPresignedDownloadUrl } from "@/lib/r2";

export type StorageMode = "r2" | "local";

export function isR2Configured(): boolean {
  return !!(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY
  );
}

export function getStorageMode(): StorageMode {
  return isR2Configured() ? "r2" : "local";
}

/** Root folder for local storage files. Absolute path survives standalone builds. */
export const LOCAL_STORAGE_ROOT =
  process.env.LOCAL_STORAGE_DIR || path.join(process.cwd(), ".data", "uploads");

/**
 * Sanitize an object key: no traversal, no backslashes, no leading/trailing slashes.
 * Throws on empty result.
 */
export function sanitizeKey(key: string): string {
  const clean = key
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");
  if (!clean) throw new Error("Invalid storage key");
  return clean;
}

/** Absolute local path for a storage key (local mode). */
export function localPathForKey(key: string): string {
  return path.join(LOCAL_STORAGE_ROOT, sanitizeKey(key));
}

export interface UploadTarget {
  uploadUrl: string;
  key: string;
  mode: StorageMode;
  expiresIn: number;
}

/**
 * Create an upload target for a key.
 * - r2:    presigned PUT URL the browser uploads to directly.
 * - local: internal PUT endpoint /api/storage/put/{key} (cookie auth).
 */
export async function createUploadTarget(
  key: string,
  contentType: string,
  expiresIn = 600,
): Promise<UploadTarget> {
  const safeKey = sanitizeKey(key);
  if (getStorageMode() === "r2") {
    const uploadUrl = await getPresignedUploadUrl(safeKey, contentType, expiresIn);
    return { uploadUrl, key: safeKey, mode: "r2", expiresIn };
  }
  return {
    uploadUrl: `/api/storage/put/${safeKey}`,
    key: safeKey,
    mode: "local",
    expiresIn,
  };
}

/**
 * Create a temporary download/stream URL for a key.
 * - r2:    presigned GET URL (expiresIn seconds).
 * - local: /api/files/{key} (auth enforced by the route).
 */
export async function createDownloadUrl(
  key: string,
  expiresIn = 3600,
): Promise<string> {
  const safeKey = sanitizeKey(key);
  if (getStorageMode() === "r2") {
    return getPresignedDownloadUrl(safeKey, expiresIn);
  }
  return `/api/files/${safeKey}`;
}

/** Save a server-side buffer to storage (local mode writes to disk, r2 uploads). */
export async function putObject(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string,
): Promise<void> {
  const safeKey = sanitizeKey(key);
  if (getStorageMode() === "r2") {
    const { uploadFile } = await import("@/lib/r2");
    await uploadFile(safeKey, body, contentType);
    return;
  }
  const filePath = localPathForKey(safeKey);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, body);
}

/** Check whether an object exists in the active storage mode. */
export async function objectExists(key: string): Promise<boolean> {
  const safeKey = sanitizeKey(key);
  if (getStorageMode() === "r2") {
    const { fileExists } = await import("@/lib/r2");
    return fileExists(safeKey);
  }
  try {
    await fs.access(localPathForKey(safeKey));
    return true;
  } catch {
    return false;
  }
}

/** Delete an object from the active storage mode. */
export async function deleteObject(key: string): Promise<void> {
  const safeKey = sanitizeKey(key);
  if (getStorageMode() === "r2") {
    const { deleteFile } = await import("@/lib/r2");
    await deleteFile(safeKey);
    return;
  }
  try {
    await fs.unlink(localPathForKey(safeKey));
  } catch {
    // ignore missing files
  }
}

/** Best-effort content type from a key extension. */
export function contentTypeForKey(key: string): string {
  const ext = safeKeyExtension(key);
  const map: Record<string, string> = {
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    m3u8: "application/vnd.apple.mpegurl",
    ts: "video/mp2t",
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    zip: "application/zip",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  };
  return map[ext] ?? "application/octet-stream";
}

function safeKeyExtension(key: string): string {
  const name = sanitizeKey(key).split("/").pop() ?? "";
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : "";
}
