/** The name of the unique index an insert or update violated, if that's why it failed. */
export function violatedUniqueIndex(error: unknown): string | null {
  // Drizzle wraps the driver's error in its own.
  const cause = error instanceof Error && error.cause ? error.cause : error;
  if (typeof cause !== "object" || cause === null) return null;
  const { code, constraint } = cause as { code?: string; constraint?: string };
  return code === "23505" ? (constraint ?? "") : null;
}
