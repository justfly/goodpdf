/**
 * GET /api/tmp/[jobId]/[filename]
 *
 * Serve temp conversion output files (PNG images).
 * Files are automatically cleaned up after 30 minutes by the cleanup cron.
 */

import { NextRequest, NextResponse } from "next/server";
import { readFile, stat } from "fs/promises";
import path from "path";

const TMP_DIR = process.env.PDF_TMP_DIR ?? "/app/tmp/uploads";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await params;

  // Security: prevent path traversal
  const safeParts = slug.map((p) => path.basename(p));
  const filePath = path.join(TMP_DIR, ...safeParts);

  // Double-check the resolved path stays inside TMP_DIR
  const resolved = path.resolve(filePath);
  const tmpResolved = path.resolve(TMP_DIR);
  if (!resolved.startsWith(tmpResolved + path.sep)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    await stat(resolved); // throws if not found
    const data = await readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const contentType =
      ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "application/octet-stream";

    return new NextResponse(data, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=1800",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
