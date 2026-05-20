/**
 * Scheduler service — runs the full scan+classify pipeline daily.
 *
 * Default schedule: every day at 06:00 (configurable via SCAN_CRON env).
 * Processes all keywords: SERP fetch → save search_logs → classify → save classifications.
 */

import { scanAllKeywords } from "./serp-scan.service";
import { classifySearchLogs } from "./classifier.service";
import { schedulerLogger } from "./logger";

const SCAN_CRON = process.env.SCAN_CRON || "0 6 * * *";

function parseCronHour(cron: string): number {
  const parts = cron.trim().split(/\s+/);
  return parseInt(parts[1], 10) || 6;
}

function msUntilNextRun(hour: number): number {
  const now = new Date();
  const next = new Date(now);
  next.setHours(hour, 0, 0, 0);

  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }

  return next.getTime() - now.getTime();
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Run the full pipeline: scan all keywords → classify results.
 */
export async function runFullPipeline(): Promise<void> {
  schedulerLogger.info("Starting full pipeline run");

  try {
    const scanResults = await scanAllKeywords();
    const allLogIds = scanResults.flatMap((r) => r.searchLogIds);

    schedulerLogger.info(
      { keywords: scanResults.length, totalLogs: allLogIds.length },
      "SERP scan complete, starting classification"
    );

    await classifySearchLogs(allLogIds);

    schedulerLogger.info("Full pipeline run completed");
  } catch (err) {
    schedulerLogger.error({ err }, "Pipeline run failed");
  }
}

/**
 * Start the daily scheduler. Runs at the configured hour, then every 24h.
 */
export function startScheduler(): void {
  const hour = parseCronHour(SCAN_CRON);
  const delay = msUntilNextRun(hour);

  schedulerLogger.info(
    { hour, nextRunInMs: delay, cron: SCAN_CRON },
    `Scheduler started — next run at ${hour}:00`
  );

  setTimeout(() => {
    runFullPipeline();
    setInterval(runFullPipeline, ONE_DAY_MS);
  }, delay);
}
