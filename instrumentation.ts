/**
 * instrumentation.ts
 * 
 * Next.js instrumentation hook — runs once at server startup.
 * Used to wait for MySQL to be ready before handling requests.
 */

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { waitForDatabase } = await import("./lib/db");
    await waitForDatabase();
  }
}
