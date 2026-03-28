/**
 * nano-banana.ts
 *
 * Nano Banana 2 (gemini-3.1-flash-image-preview) integration.
 * Supports two PDF page optimization modes:
 *   - repair:   fix blurry fonts, remove watermarks, preserve layout
 *   - redesign: restyle with creative illustrations (5 style options)
 *
 * The Gemini image generation API accepts an image + text prompt and returns
 * a new image. We send each PDF page image and receive the optimized version.
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import fs from "fs";
import path from "path";

const MODEL_ID = "gemini-3.1-flash-image-preview";

// imageSize "2K" corresponds to 2048px on the long edge.
// We request this via responseModalities and generation config.
const IMAGE_SIZE = "2K"; // passed as a label; actual resolution in generationConfig

export type OptimizeMode = "repair" | "redesign";
export type DesignStyle = "minimal" | "fresh" | "cute" | "cartoon" | "business";

export interface OptimizePageOptions {
  mode: OptimizeMode;
  style?: DesignStyle; // only for redesign
}

export interface OptimizePageResult {
  /** Absolute path to the saved optimized image */
  outputPath: string;
  /** Duration of the AI call in ms */
  durationMs: number;
  /** The prompt sent to the model */
  prompt: string;
}

// ─── Prompt builders ──────────────────────────────────────────────────────────

function buildRepairPrompt(): string {
  return (
    "You are a professional PDF restoration expert. " +
    "Your task is to restore this scanned PDF page image to pristine quality:\n" +
    "1. 修復模糊字體至極度清晰 — sharpen all text to crystal-clear readability, eliminating any blur or pixelation.\n" +
    "2. 無痕移除浮水印 — seamlessly remove all watermarks without leaving any trace or artifact.\n" +
    "3. 完全保持原始排版 — preserve every element of the original layout exactly: text positions, font sizes, columns, tables, images, and margins.\n" +
    "4. Enhance contrast and brightness to professional print quality.\n" +
    "5. Do NOT add, remove, or rearrange any content. Output must be the exact same page with improvements only.\n" +
    `Output size: ${IMAGE_SIZE} (2048px on the long edge). Format: PNG.`
  );
}

const STYLE_PROMPTS: Record<DesignStyle, string> = {
  minimal:
    "Apply a clean minimalist design: white space, thin lines, neutral palette (black/white/grey), modern sans-serif typography. Remove decorative clutter.",
  fresh:
    "Apply a fresh, vibrant design: light pastel colors, rounded corners, friendly typography, subtle nature-inspired accents (leaves, water, sky tones).",
  cute:
    "Apply a cute, playful design: soft warm colors (pink, peach, lavender), rounded bubbly fonts, small decorative icons and doodles, friendly and approachable feel.",
  cartoon:
    "Apply a cartoon/comic design: bold outlines, flat bright colors, expressive typography, playful speech-bubble accents and hand-drawn style illustrations.",
  business:
    "Apply a professional business design: deep navy/charcoal palette, crisp typography, structured grid layout, subtle geometric accents, executive presentation quality.",
};

function buildRedesignPrompt(style: DesignStyle): string {
  const styleDesc = STYLE_PROMPTS[style];
  return (
    "You are a professional graphic designer. Redesign this PDF page image while strictly preserving all text content:\n" +
    `Style: ${styleDesc}\n` +
    "Requirements:\n" +
    "1. 內容保真 — Preserve ALL text content word-for-word. Do not alter, add, or remove any text.\n" +
    "2. 創意插圖 — Add tasteful, relevant decorative illustrations or icons that complement the content and style.\n" +
    "3. Redesign the visual layout, colors, and typography to match the chosen style.\n" +
    "4. Ensure the page remains readable and professional.\n" +
    `Output size: ${IMAGE_SIZE} (2048px on the long edge). Format: PNG.`
  );
}

// ─── Core function ────────────────────────────────────────────────────────────

/**
 * Optimize a single PDF page image using Nano Banana 2.
 *
 * @param inputImagePath  Absolute path to the input PNG image (a PDF page)
 * @param outputDir       Directory to save the optimized image
 * @param pageNumber      Page number (for filename)
 * @param options         Mode and optional style
 * @returns               Result with outputPath, durationMs, prompt
 */
export async function optimizePage(
  inputImagePath: string,
  outputDir: string,
  pageNumber: number,
  options: OptimizePageOptions
): Promise<OptimizePageResult> {
  const apiKey = process.env.GOOGLE_AI_API_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_AI_API_KEY environment variable is not set");
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: MODEL_ID,
    generationConfig: {
      // Request image output
      // @ts-expect-error: responseModalities is part of the image generation API
      responseModalities: ["image", "text"],
    },
  });

  const prompt =
    options.mode === "repair"
      ? buildRepairPrompt()
      : buildRedesignPrompt(options.style ?? "minimal");

  // Read the input image
  const imageBuffer = fs.readFileSync(inputImagePath);
  const base64Image = imageBuffer.toString("base64");
  const mimeType = "image/png";

  const startMs = Date.now();

  const result = await model.generateContent([
    {
      inlineData: {
        data: base64Image,
        mimeType,
      },
    },
    { text: prompt },
  ]);

  const durationMs = Date.now() - startMs;
  const response = result.response;

  // Extract image data from response
  let outputImageBase64: string | null = null;

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.mimeType?.startsWith("image/")) {
      outputImageBase64 = part.inlineData.data;
      break;
    }
  }

  if (!outputImageBase64) {
    throw new Error(
      `No image returned by Nano Banana 2 for page ${pageNumber}. ` +
        `Response text: ${response.text()}`
    );
  }

  // Save the optimized image
  const outputFilename = `optimized_page_${String(pageNumber).padStart(3, "0")}.png`;
  const outputPath = path.join(outputDir, outputFilename);
  fs.writeFileSync(outputPath, Buffer.from(outputImageBase64, "base64"));

  return { outputPath, durationMs, prompt };
}

// ─── Batch processor ──────────────────────────────────────────────────────────

export interface BatchProcessOptions extends OptimizePageOptions {
  /** Called after each page is processed */
  onPageComplete?: (pageNumber: number, result: OptimizePageResult | null, error?: Error) => Promise<void>;
}

export interface BatchProcessResult {
  succeededPages: number;
  failedPages: number;
  outputPaths: string[]; // ordered by page number, null entries replaced with original
}

/**
 * Process all pages of a PDF job sequentially.
 * Continues on individual page failures (logs error, keeps original).
 */
export async function processAllPages(
  inputImagePaths: string[],
  outputDir: string,
  options: BatchProcessOptions
): Promise<BatchProcessResult> {
  const outputPaths: string[] = [];
  let succeededPages = 0;
  let failedPages = 0;

  for (let i = 0; i < inputImagePaths.length; i++) {
    const pageNumber = i + 1;
    const inputPath = inputImagePaths[i];

    try {
      const result = await optimizePage(inputPath, outputDir, pageNumber, options);
      outputPaths.push(result.outputPath);
      succeededPages++;

      if (options.onPageComplete) {
        await options.onPageComplete(pageNumber, result);
      }
    } catch (err) {
      console.error(`[nano-banana] Page ${pageNumber} failed:`, err);
      // Fall back to original image on failure
      outputPaths.push(inputPath);
      failedPages++;

      if (options.onPageComplete) {
        await options.onPageComplete(pageNumber, null, err as Error);
      }
    }
  }

  return { succeededPages, failedPages, outputPaths };
}
