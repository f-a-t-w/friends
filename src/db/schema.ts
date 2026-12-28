import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

// Millisecond precision, to match JS dates. Postgres defaults to microseconds,
// which would make the chat's `since` cursor return the last message again.
const instant = (name: string) =>
  timestamp(name, { withTimezone: true, precision: 3 });

const createdAt = () => instant("created_at").notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    // Null until the person opens a link sent to the address.
    emailVerifiedAt: instant("email_verified_at"),
    username: text("username").notNull(),
    displayName: text("display_name").notNull(),
    passwordHash: text("password_hash").notNull(),
    // Picks the colour of the user's leaf marker.
    avatarSeed: text("avatar_seed").notNull(),
    // The icon the user chose for their marker. Null shows their initials.
    avatarIcon: text("avatar_icon"),
    bio: text("bio"),
    // Copied into the session token at sign-in. Raising it signs out every
    // session the account has.
    sessionVersion: integer("session_version").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("users_email_idx").on(t.email),
    uniqueIndex("users_username_idx").on(t.username),
  ],
);

/**
 * The coordinates stored here are ALREADY FUZZED to a ~25km grid cell centre by
 * `fuzzLocation`. The user's precise position is never written to disk — it
 * exists only in memory for the duration of the request that sets it.
 */
export const userLocations = pgTable("user_locations", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  // Nullable: a row exists as soon as the user expresses a sharing preference,
  // which can happen before they have ever set a location. Storing 0/0 instead
  // would drop them onto Null Island on the map.
  lat: doublePrecision("lat"),
  lon: doublePrecision("lon"),
  // Human-readable "Berlin, Germany", resolved offline from the city list.
  label: text("label"),
  sharing: boolean("sharing").notNull().default(true),
  updatedAt: instant("updated_at").notNull().defaultNow(),
});

export type EmailTokenPurpose = "verify-email" | "reset-password";

/** One-time links sent by email. See `src/lib/email-tokens.ts`. */
export const emailTokens = pgTable(
  "email_tokens",
  {
    // Only a hash, so reading this table isn't enough to take over an account.
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose").$type<EmailTokenPurpose>().notNull(),
    expiresAt: instant("expires_at").notNull(),
  },
  (t) => [index("email_tokens_user_idx").on(t.userId, t.purpose)],
);

export type FriendshipStatus = "pending" | "accepted" | "declined";

export const friendships = pgTable(
  "friendships",
  {
    id: id(),
    requesterId: text("requester_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    addresseeId: text("addressee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status")
      .$type<FriendshipStatus>()
      .notNull()
      .default("pending"),
    createdAt: createdAt(),
    respondedAt: instant("responded_at"),
  },
  (t) => [
    // One row per pair of people, whichever of them asked.
    uniqueIndex("friendships_pair_idx").on(
      sql`least(${t.requesterId}, ${t.addresseeId})`,
      sql`greatest(${t.requesterId}, ${t.addresseeId})`,
    ),
    index("friendships_addressee_idx").on(t.addresseeId, t.status),
    index("friendships_requester_idx").on(t.requesterId, t.status),
  ],
);

/**
 * Kept apart from friendships because each side can block the other
 * independently. Blocking deletes the friendship.
 */
export const blocks = pgTable(
  "blocks",
  {
    blockerId: text("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: text("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    index("blocks_blocked_idx").on(t.blockedId),
  ],
);

/** Attempt counters for `src/lib/rate-limit.ts`. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    // A hash, so that no email or IP address is stored.
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    resetAt: instant("reset_at").notNull(),
  },
  (t) => [index("rate_limits_reset_idx").on(t.resetAt)],
);

export type InviteStatus = "pending" | "accepted" | "revoked";

export const invites = pgTable(
  "invites",
  {
    id: id(),
    code: text("code").notNull(),
    inviterId: text("inviter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Optional: set when the invite was addressed to a specific email.
    email: text("email"),
    status: text("status").$type<InviteStatus>().notNull().default("pending"),
    createdAt: createdAt(),
    acceptedAt: instant("accepted_at"),
    acceptedByUserId: text("accepted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (t) => [
    uniqueIndex("invites_code_idx").on(t.code),
    index("invites_inviter_idx").on(t.inviterId),
  ],
);

/**
 * `userAId` / `userBId` are stored in lexicographic order so that any pair of
 * users maps to exactly one row regardless of who opened the chat.
 */
export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    userAId: text("user_a_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userBId: text("user_b_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("conversations_pair_idx").on(t.userAId, t.userBId),
    index("conversations_b_idx").on(t.userBId),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderId: text("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: instant("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
    readAt: instant("read_at"),
  },
  (t) => [
    index("messages_conversation_idx").on(t.conversationId, t.createdAt),
    index("messages_unread_idx").on(t.conversationId, t.senderId, t.readAt),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type UserLocation = typeof userLocations.$inferSelect;
export type Friendship = typeof friendships.$inferSelect;
export type Invite = typeof invites.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
