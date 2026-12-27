import "server-only";

import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { userLocations, users } from "@/db/schema";
import { friendIds } from "@/lib/friends";
import { describeLocation } from "@/lib/geo/cities";
import { type Coordinates, fuzzLocation } from "@/lib/geo/fuzz";
import { publicUserColumns } from "@/lib/users";

export type FriendMarker = {
  id: string;
  username: string;
  displayName: string;
  avatarSeed: string;
  avatarIcon: string | null;
  bio: string | null;
  /** Already fuzzed. There is no precise value anywhere in the system. */
  lat: number;
  lon: number;
  label: string | null;
  updatedAt: number;
};

/**
 * Fuzzes a precise coordinate and stores only the result. The caller's exact
 * position is discarded when this function returns — it is never written to
 * disk, never logged, and never sent to another client.
 */
export async function setUserLocation(userId: string, precise: Coordinates) {
  const fuzzed = fuzzLocation(precise, userId);
  const label = describeLocation(fuzzed.lat, fuzzed.lon);
  const now = new Date();

  await db
    .insert(userLocations)
    .values({
      userId,
      lat: fuzzed.lat,
      lon: fuzzed.lon,
      label,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userLocations.userId,
      set: { lat: fuzzed.lat, lon: fuzzed.lon, label, updatedAt: now },
    });

  return { ...fuzzed, label };
}

export async function setSharing(userId: string, sharing: boolean) {
  await db
    .insert(userLocations)
    .values({ userId, lat: null, lon: null, sharing })
    .onConflictDoUpdate({
      target: userLocations.userId,
      set: { sharing },
    });
}

export async function getMyLocation(userId: string) {
  return db.query.userLocations.findFirst({
    where: eq(userLocations.userId, userId),
  });
}

export async function clearMyLocation(userId: string) {
  await db.delete(userLocations).where(eq(userLocations.userId, userId));
}

/**
 * The map feed. Returns accepted friends who have location sharing on and have
 * actually set a location. Selects columns explicitly — a `select *` here would
 * be the obvious place for a future column to leak.
 */
export async function getFriendMarkers(
  userId: string,
): Promise<FriendMarker[]> {
  const ids = await friendIds(userId);
  if (ids.length === 0) return [];

  const rows = await db
    .select({
      ...publicUserColumns,
      lat: userLocations.lat,
      lon: userLocations.lon,
      label: userLocations.label,
      updatedAt: userLocations.updatedAt,
    })
    .from(userLocations)
    .innerJoin(users, eq(users.id, userLocations.userId))
    .where(
      and(
        inArray(userLocations.userId, ids),
        eq(userLocations.sharing, true),
        isNotNull(userLocations.lat),
        isNotNull(userLocations.lon),
      ),
    );

  return rows.flatMap((row) =>
    // The isNotNull filters above guarantee these, but narrow explicitly rather
    // than asserting — a null slipping through would render a marker at 0,0.
    row.lat === null || row.lon === null
      ? []
      : [
          {
            id: row.id,
            username: row.username,
            displayName: row.displayName,
            avatarSeed: row.avatarSeed,
            avatarIcon: row.avatarIcon,
            bio: row.bio,
            lat: row.lat,
            lon: row.lon,
            label: row.label,
            updatedAt: row.updatedAt.getTime(),
          },
        ],
  );
}
