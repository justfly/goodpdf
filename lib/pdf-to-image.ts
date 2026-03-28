/**
 * pdf-to-image.ts
 *
 * PDF → PNG conversion utility using pdf2pic (ImageMagick + Ghostscript).
 * Supports multi-page PDFs with 3x scale (density 216 dpi = 72*3).
 *
 * Requirements (installed in Docker via Dockerfile):
 *   - ghostscript
 *   - imagemagick (with PDF policy enabled)
 */

import { fromPath } from "pdf2pic";
import fs from "fs";
import path from "path";

const TMP_DIR = process.env.PDF_TMP_DIR ?? "/app/tmp/uploads";
const DEFAULT_SCALE = 3.0;
// Standard PDF resolution is 72 DPI; scale 3x = 216 DPI
const BASE_DPI = 72;

export interface ConvertOptions {
  scale?: number; // default 3.0
  format?: "png" | "jpeg"; // default png
}

export interface ConvertResult {
  /** Directory where all page images are saved */
  outputDir: string;
  /** Ordered list of absolute file paths, one per page */
  pages: string[];
  /** Total pages converted */
  pageCount: number;
}

/**
 * Convert a PDF file to per-page PNG images.
 *
 * @param pdfPath  Absolute path to the source PDF file
 * @param jobId    Unique job identifier used as sub-directory name
 * @param options  Conversion options (scale, format)
 */
export async function convertPdfToImages(
  pdfPath: string,
  jobId: string,
  options: ConvertOptions = {}
): Promise<ConvertResult> {
  const scale = options.scale ?? DEFAULT_SCALE;
  const format = options.format ?? "png";
  const density = Math.round(BASE_DPI * scale); // e.g. 216

  // Create a job-specific temp directory
  const outputDir = path.join(TMP_DIR, jobId);
  fs.mkdirSync(outputDir, { recursive: true });

  const converter = fromPath(pdfPath, {
    density,
    saveFilename: "page",
    savePath: outputDir,
    format,
    width: undefined,
    height: undefined,
  });

  // Convert all pages (-1 = all)
  const results = await converter.bulk(-1, { responseType: "image" });

  const pages = results
    .filter((r) => r.path != null)
    .sort((a, b) => (a.page ?? 0) - (b.page ?? 0))
    .map((r) => r.path as string);

  return {
    outputDir,
    pages,
    pageCount: pages.length,
  };
}

/**
 * Ensure the global tmp uploads directory exists.
 * Called once at server start.
 */
export function ensureTmpDir(): void {
  fs.mkdirSync(TMP_DIR, { recursive: true });
}
