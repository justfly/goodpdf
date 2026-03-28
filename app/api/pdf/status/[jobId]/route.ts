/**
 * GET /api/pdf/status/:jobId
 *
 * Returns the current optimization status for a job.
 *
 * Response 200:
 *   {
 *     jobId, status, mode, style, progress, currentPage, totalPages,
 *     startedAt, completedAt, errorMessage, downloadUrl?
 *   }
 */

import { NextRequest, NextResponse } from "next/server";
import { getJob } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await params;

  if (!jobId) {
    return NextResponse.json({ error: "Missing jobId" }, { status: 400 });
  }

  const job = await getJob(jobId).catch(() => null);
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const response: Record<string, unknown> = {
    jobId: job.id,
    status: job.status,
    mode: job.mode,
    style: job.style,
    progress: job.progress,
    currentPage: job.current_page,
    totalPages: job.page_count,
    startedAt: job.started_at,
    completedAt: job.completed_at,
    errorMessage: job.error_message,
  };

  if (job.status === "completed" && job.output_name) {
    response.downloadUrl = `/api/pdf/download/${jobId}`;
    response.downloadExpiresAt = job.download_expires_at;
  }

  return NextResponse.json(response);
}
