/**
 * db.ts
 *
 * MySQL 2 connection pool for goodpdf.
 * DB_HOST should be the Docker container name (e.g., goodpdf-mysql) in Docker environments.
 */

import mysql from "mysql2/promise";

const pool = mysql.createPool({
  host: process.env.DB_HOST ?? "goodpdf-mysql",
  port: parseInt(process.env.DB_PORT ?? "3306"),
  user: process.env.DB_USER ?? "goodpdf",
  password: process.env.DB_PASSWORD ?? "goodpdf_pass_2026",
  database: process.env.DB_NAME ?? "goodpdf",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: "utf8mb4",
});

export default pool;

/**
 * Retry connecting to MySQL until successful or max attempts reached.
 * Call this at app startup to ensure DB is ready before handling requests.
 */
export async function waitForDatabase(maxRetries = 20, delayMs = 3000): Promise<void> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const conn = await pool.getConnection();
      await conn.ping();
      conn.release();
      console.log(`[db] MySQL connected (attempt ${attempt})`);
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[db] MySQL not ready (attempt ${attempt}/${maxRetries}): ${msg}`);
      if (attempt === maxRetries) {
        throw new Error(`[db] Failed to connect to MySQL after ${maxRetries} attempts`);
      }
      await new Promise((res) => setTimeout(res, delayMs));
    }
  }
}

export interface PdfJob {
  id: string;
  original_name: string;
  original_path: string;
  page_count: number;
  file_size_bytes: number;
  mode: "repair" | "redesign" | null;
  style: "minimal" | "fresh" | "cute" | "cartoon" | "business" | null;
  status: "pending" | "processing" | "completed" | "failed";
  progress: number;
  current_page: number;
  output_path: string | null;
  output_name: string | null;
  download_expires_at: string | null;
  error_message: string | null;
  retry_count: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string;
}

export async function getJob(jobId: string): Promise<PdfJob | null> {
  const [rows] = await pool.execute<mysql.RowDataPacket[]>(
    "SELECT * FROM pdf_jobs WHERE id = ?",
    [jobId]
  );
  return (rows[0] as PdfJob) ?? null;
}

export async function updateJobStatus(
  jobId: string,
  status: PdfJob["status"],
  extra: Partial<PdfJob> = {}
): Promise<void> {
  const fields: string[] = ["status = ?"];
  const values: unknown[] = [status];

  if (status === "processing") {
    fields.push("started_at = NOW()");
  }
  if (status === "completed") {
    fields.push("completed_at = NOW()");
    if (extra.output_path) { fields.push("output_path = ?"); values.push(extra.output_path); }
    if (extra.output_name) { fields.push("output_name = ?"); values.push(extra.output_name); }
    if (extra.download_expires_at) { fields.push("download_expires_at = ?"); values.push(extra.download_expires_at); }
  }
  if (status === "failed") {
    fields.push("error_message = ?", "retry_count = retry_count + 1");
    values.push(extra.error_message ?? "Unknown error");
  }

  values.push(jobId);
  await pool.execute(
    `UPDATE pdf_jobs SET ${fields.join(", ")} WHERE id = ?`,
    values
  );
}

export async function updateJobProgress(
  jobId: string,
  currentPage: number,
  totalPages: number
): Promise<void> {
  const progress = Math.round((currentPage / totalPages) * 100);
  await pool.execute(
    "UPDATE pdf_jobs SET current_page = ?, progress = ? WHERE id = ?",
    [currentPage, progress, jobId]
  );
}

export async function upsertPageRecord(
  jobId: string,
  pageNumber: number,
  fields: {
    status?: string;
    input_image_path?: string;
    output_image_path?: string;
    ai_prompt?: string;
    ai_model?: string;
    ai_duration_ms?: number;
    error_message?: string;
  }
): Promise<void> {
  const cols = ["job_id", "page_number", ...Object.keys(fields)];
  const vals = [jobId, pageNumber, ...Object.values(fields)];
  const updates = Object.keys(fields).map((k) => `${k} = VALUES(${k})`);

  await pool.execute(
    `INSERT INTO pdf_pages (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})
     ON DUPLICATE KEY UPDATE ${updates.join(", ")}`,
    vals
  );
}
