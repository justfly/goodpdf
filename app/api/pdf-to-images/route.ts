/**
 * POST /api/pdf-to-images
 *
 * Accepts a multipart/form-data upload with a single PDF file.
 * Converts all pages to PNG at 3x scale and returns the file paths.
 *
 * Request:
 *   Content-Type: multipart/form-data
 *   file: <PDF binary>
 *   scale: (optional) number, default 3.0
 *
 * Response 200:
 *   {
 *     jobId: string,
 *     pageCount: number,
 *     pages: string[],   // relative URLs: /tmp/<jobId>/page.<n>.png
 *     outputDir: string
 *   }
 *
 * Response 400 / 500 on error.
 */

import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { convertPdfToImages, ensureTmpDir } from "@/lib/pdf-to-image";

const TMP_DIR = process.env.PDF_TMP_DIR ?? "/app/tmp/uploads";
const MAX_PDF_SIZE_MB = 50;

export const runtime = "nodejs"; // Required for file system access

export async function POST(req: NextRequest) {
  try {
    ensureTmpDir();

    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "Missing file field" }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      return NextResponse.json({ error: "Only PDF files are accepted" }, { status: 400 });
    }

    const maxBytes = MAX_PDF_SIZE_MB * 1024 * 1024;
    if (file.size > maxBytes) {
      return NextResponse.json(
        { error: `File too large (max ${MAX_PDF_SIZE_MB} MB)` },
        { status: 400 }
      );
    }

    const scaleParam = formData.get("scale");
    const scale = scaleParam ? parseFloat(scaleParam as string) : 3.0;
    if (isNaN(scale) || scale <= 0 || scale > 10) {
      return NextResponse.json({ error: "Invalid scale (0 < scale <= 10)" }, { status: 400 });
    }

    // Generate a unique job ID and save the uploaded PDF
    const jobId = crypto.randomUUID();
    const jobDir = path.join(TMP_DIR, jobId);
    await mkdir(jobDir, { recursive: true });

    const pdfPath = path.join(jobDir, "input.pdf");
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(pdfPath, buffer);

    // Convert PDF -> per-page PNG images
    const result = await convertPdfToImages(pdfPath, jobId, { scale });

    // Return relative paths that can be served via /api/tmp or directly
    const pageUrls = result.pages.map((absPath) => {
      const rel = path.relative(TMP_DIR, absPath);
      return `/api/tmp/${rel}`;
    });

    return NextResponse.json({
      jobId,
      pageCount: result.pageCount,
      pages: pageUrls,
      outputDir: result.outputDir,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[pdf-to-images] Error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
