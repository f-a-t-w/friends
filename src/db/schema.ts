import {
  boolean,
  doublePrecision,
  index,
  pgTable,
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
    username: text("username").notNull(),
    displayName: text("display_name").notNull(),
    passwordHash: text("password_hash").notNull(),
    // Picks the colour of the user's leaf marker.
    avatarSeed: text("avatar_seed").notNull(),
    // The icon the user chose for their marker. Null shows their initials.
    avatarIcon: text("avatar_icon"),
    bio: text("bio"),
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

export type FriendshipStatus = "pending" | "accepted" | "declined" | "blocked";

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
    // One row per ordered pair. The query layer checks both directions before
    // inserting, so a reciprocal request is folded into the existing row.
    uniqueIndex("friendships_pair_idx").on(t.requesterId, t.addresseeId),
    index("friendships_addressee_idx").on(t.addresseeId, t.status),
    index("friendships_requester_idx").on(t.requesterId, t.status),
  ],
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
