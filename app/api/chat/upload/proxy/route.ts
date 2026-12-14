import { NextResponse } from "next/server";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { chatObjectKey, presignPut } from "@/lib/r2";
import { PROXY_UPLOAD_MAX_BYTES } from "@/lib/utils/attachments";

/**
 * Fallback for chat uploads when the browser can't PUT straight to R2 (the bucket has no CORS rule for this
 * origin). The file comes through this route and the server PUTs it to R2 — servers aren't subject to CORS.
 * Vercel caps request bodies at ~4.5 MB, so this only takes files up to PROXY_UPLOAD_MAX_BYTES; bigger files
 * need the bucket's CORS rule (see uploadChatFile).
 */
export async function POST(req: Request) {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") ?? "";
  const name = url.searchParams.get("name") ?? "";
  if (!/^(project|ticket)-\d+$/.test(scope) || !name) return NextResponse.json({ error: "Invalid upload request" }, { status: 400 });

  const body = await req.arrayBuffer();
  if (body.byteLength === 0) return NextResponse.json({ error: "File is empty" }, { status: 400 });
  if (body.byteLength > PROXY_UPLOAD_MAX_BYTES) return NextResponse.json({ error: "File too big for this upload path" }, { status: 413 });

  try {
    const { uploadUrl, publicUrl } = presignPut(chatObjectKey(scope, name));
    const type = req.headers.get("content-type") || "application/octet-stream";
    const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": type }, body });
    if (!put.ok) return NextResponse.json({ error: `Storage refused the file (${put.status})` }, { status: 502 });
    return NextResponse.json({ publicUrl });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Upload failed" }, { status: 500 });
  }
}
