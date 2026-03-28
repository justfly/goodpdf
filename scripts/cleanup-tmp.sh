#!/bin/sh
# cleanup-tmp.sh - Remove temp uploads older than 30 minutes
# Run via cron: */30 * * * * /app/scripts/cleanup-tmp.sh

TMP_DIR="/app/tmp/uploads"
MAX_AGE_MINUTES=30
LOG_PREFIX="[cleanup-tmp $(date '+%Y-%m-%d %H:%M:%S')]"

if [ ! -d "$TMP_DIR" ]; then
  echo "$LOG_PREFIX tmp dir not found, skipping."
  exit 0
fi

COUNT=$(find "$TMP_DIR" -type f -mmin +$MAX_AGE_MINUTES | wc -l)

if [ "$COUNT" -gt 0 ]; then
  echo "$LOG_PREFIX Removing $COUNT old file(s)..."
  find "$TMP_DIR" -type f -mmin +$MAX_AGE_MINUTES -delete
  # Remove empty subdirectories too
  find "$TMP_DIR" -type d -empty -not -path "$TMP_DIR" -delete
  echo "$LOG_PREFIX Done."
else
  echo "$LOG_PREFIX No stale files found."
fi
