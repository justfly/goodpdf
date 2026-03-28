/**
 * POST /api/pdf/optimize
 *
 * Triggers AI optimization for an existing PDF job (non-blocking).
 * The actual processing runs in the background via setImmediate.
 *
 * Request body (JSON):
 *   {
 *     "jobId": "uuid-v4",
 *     "mode": "repair" | "redesign",
 *     "style": "minimal" | "fresh" | "cute" | "cartoon" | "business"  // redesign only
 *   }
 *
 * Response 202:
 *   { "success": true, "jobId": "...", "status": "pending", "statusUrl": "..." }
 *
 * Errors: 400 | 404 | 409 | 500
 */

import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { PDFDocument } from "pdf-lib";
import fs from "fs";
import { getJob, updateJobStatus, updateJobProgress, upsertPageRecord } from "@/lib/db";
import { processAllPages, OptimizeMode, DesignStyle } from "@/lib/nano-banana";
import { convertPdfToImages } from "@/lib/pdf-to-image";

export const runtime = "nodejs";

const TMP_DIR = process.env.PDF_TMP_DIR ?? "/app/tmp/uploads";
const VALID_MODES = ["repair", "redesign"] as const;
const VALID_STYLES = ["minimal", "fresh", "cute", "cartoon", "business"] as const;

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  let body: { jobId?: string; mode?: string; style?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { jobId, mode, style } = body;

  // Validate inputs
  if (!jobId || typeof jobId !== "string") {
    return NextResponse.json({ error: "Missing or invalid jobId" }, { status: 400 });
  }
  if (!mode || !VALID_MODES.includes(mode as OptimizeMode)) {
    return NextResponse.json(
      { error: `Invalid mode. Must be one of: ${VALID_MODES.join(", ")}` },
      { status: 400 }
    );
  }
  if (mode === "redesign" && style && !VALID_STYLES.includes(style as DesignStyle)) {
    return NextResponse.json(
      { error: `Invalid style. Must be one of: ${VALID_STYLES.join(", ")}` },
      { status: 400 }
    );
  }

  // Fetch job from DB
  const job = await getJob(jobId).catch(() => null);
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  // Guard against duplicate triggers
  if (job.status === "processing") {
    return NextResponse.json(
      { error: "Job is already processing" },
      { status: 409 }
    );
  }
  if (job.status === "completed") {
    return NextResponse.json(
      { error: "Job is already completed" },
      { status: 409 }
    );
  }

  // Mark as pending (mode is set in DB during async processing)
  // Kick off background processing
  setImmediate(() => runOptimization(jobId, job.original_path, mode as OptimizeMode, style as DesignStyle | undefined, job.page_count, job.original_name));

  return NextResponse.json(
    {
      success: true,
      jobId,
      status: "pending",
      estimatedSeconds: job.page_count * 15, // rough estimate: ~15s/page
      statusUrl: `/api/pdf/status/${jobId}`,
    },
    { status: 202 }
  );
}

// ─── Background worker ────────────────────────────────────────────────────────

async function runOptimization(
  jobId: string,
  originalPdfPath: string,
  mode: OptimizeMode,
  style: DesignStyle | undefined,
  knownPageCount: number,
  originalName: string
): Promise<void> {
  const jobTmpDir = path.join(TMP_DIR, jobId);
  const optimizedDir = path.join(jobTmpDir, "optimized");

  try {
    // 1. Mark as processing
    await updateJobStatus(jobId, "processing");

    // 2. Convert PDF to images (re-use or re-run)
    let inputImages: string[];
    const pagesDir = path.join(jobTmpDir, "pages");
    const existingPages = fs.existsSync(pagesDir)
      ? fs.readdirSync(pagesDir).filter((f) => f.endsWith(".png")).sort()
      : [];

    if (existingPages.length > 0) {
      inputImages = existingPages.map((f) => path.join(pagesDir, f));
    } else {
      const pdfPath = path.join(jobTmpDir, "input.pdf");
      if (!fs.existsSync(pdfPath)) {
        throw new Error(`Original PDF not found at ${pdfPath}`);
      }
      const conversion = await convertPdfToImages(pdfPath, `${jobId}_pages`);
      inputImages = conversion.pages;
    }

    const totalPages = inputImages.length || knownPageCount;

    // 3. Ensure output dir
    fs.mkdirSync(optimizedDir, { recursive: true });

    // 4. Process each page with Nano Banana 2
    const batchResult = await processAllPages(inputImages, optimizedDir, {
      mode,
      style,
      onPageComplete: async (pageNumber, result, error) => {
        // Update per-page record
        await upsertPageRecord(jobId, pageNumber, {
          status: error ? "failed" : "completed",
          input_image_path: inputImages[pageNumber - 1],
          output_image_path: result?.outputPath ?? undefined,
          ai_prompt: result?.prompt ?? undefined,
          ai_model: "gemini-3.1-flash-image-preview",
          ai_duration_ms: result?.durationMs ?? undefined,
          error_message: error?.message ?? undefined,
        });

        // Update overall job progress
        await updateJobProgress(jobId, pageNumber, totalPages);
      },
    });

    // 5. Reassemble optimized pages into a PDF
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const baseName = originalName.replace(/\.pdf$/i, "");
    const outputName = `optimized_${baseName}_${timestamp}.pdf`;
    const outputPath = path.join(jobTmpDir, outputName);

    await assembleImagesToPdf(batchResult.outputPaths, outputPath);

    // 6. Calculate download expiry (24 hours)
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");

    // 7. Mark completed
    await updateJobStatus(jobId, "completed", {
      output_path: outputPath,
      output_name: outputName,
      download_expires_at: expiresAt,
    });

    console.log(
      `[nano-banana] Job ${jobId} completed. ` +
        `${batchResult.succeededPages}/${totalPages} pages succeeded.`
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[nano-banana] Job ${jobId} failed:`, message);
    await updateJobStatus(jobId, "failed", { error_message: message });
  }
}

// ─── PDF assembly ─────────────────────────────────────────────────────────────

async function assembleImagesToPdf(imagePaths: string[], outputPath: string): Promise<void> {
  // Dynamic import to avoid issues if pdf-lib is not installed
  let PDFDocumentClass: typeof PDFDocument;
  try {
    const pdfLib = await import("pdf-lib");
    PDFDocumentClass = pdfLib.PDFDocument;
  } catch {
    throw new Error("pdf-lib is not installed. Run: npm install pdf-lib");
  }

  const pdfDoc = await PDFDocumentClass.create();

  for (const imgPath of imagePaths) {
    const imgBuffer = fs.readFileSync(imgPath);
    let embeddedImage;

    if (imgPath.toLowerCase().endsWith(".jpg") || imgPath.toLowerCase().endsWith(".jpeg")) {
      embeddedImage = await pdfDoc.embedJpg(imgBuffer);
    } else {
      embeddedImage = await pdfDoc.embedPng(imgBuffer);
    }

    const page = pdfDoc.addPage([embeddedImage.width, embeddedImage.height]);
    page.drawImage(embeddedImage, {
      x: 0,
      y: 0,
      width: embeddedImage.width,
      height: embeddedImage.height,
    });
  }

  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync(outputPath, pdfBytes);
}
