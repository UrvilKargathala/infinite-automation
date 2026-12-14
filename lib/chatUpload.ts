import type { Attachment } from "@/types";
import { PROXY_UPLOAD_MAX_BYTES } from "@/lib/utils/attachments";

/** PUT the file to a presigned URL with real upload progress (fetch can't report it). */
function putWithProgress(url: string, file: File, onProgress?: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    if (file.type) xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Storage refused the file (${xhr.status})`)));
    xhr.onerror = () => reject(new DirectUploadBlocked());
    xhr.send(file);
  });
}

/** The browser couldn't reach R2 at all — almost always a missing CORS rule on the bucket for this origin. */
class DirectUploadBlocked extends Error {
  constructor() { super("Couldn't reach file storage"); }
}

/** Fallback: send the file through our own route, which PUTs it to R2 server-side (no CORS involved). Small files only. */
async function uploadViaServer(file: File, scope: string, onProgress?: (percent: number) => void): Promise<string> {
  if (file.size > PROXY_UPLOAD_MAX_BYTES) {
    throw new Error("File storage is blocking uploads from this site (missing CORS rule). Files over 4 MB can't be sent until it's fixed.");
  }
  const qs = new URLSearchParams({ scope, name: file.name });
  const res = await fetch(`/api/chat/upload/proxy?${qs}`, {
    method: "POST",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  const out = (await res.json().catch(() => ({}))) as { publicUrl?: string; error?: string };
  if (!res.ok || !out.publicUrl) throw new Error(out.error ?? "Upload failed");
  onProgress?.(100);
  return out.publicUrl;
}

/**
 * Upload one chat file straight from the browser to Cloudflare R2. Going through our own API route would cap files at
 * ~4.5 MB on Vercel — too small for phone photos, videos, PDFs and spreadsheets — so the route only hands out a signed link.
 */
export async function uploadChatFile(file: File, scope: string, onProgress?: (percent: number) => void): Promise<Attachment> {
  const res = await fetch("/api/chat/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scope, name: file.name, size: file.size }),
  });
  const link = (await res.json().catch(() => ({}))) as { uploadUrl?: string; publicUrl?: string; error?: string };
  if (!res.ok || !link.uploadUrl || !link.publicUrl) throw new Error(link.error ?? "Couldn't start the upload");

  let url = link.publicUrl;
  try {
    await putWithProgress(link.uploadUrl, file, onProgress);
  } catch (err) {
    if (!(err instanceof DirectUploadBlocked)) throw err;
    url = await uploadViaServer(file, scope, onProgress);
  }
  return { url, name: file.name, type: file.type || "application/octet-stream", size: file.size };
}
