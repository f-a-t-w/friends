/**
 * Seeds a demo world: one account you can sign into, ~100 friends scattered
 * across real cities, pending requests in both directions, and some chat
 * history.
 *
 * Locations go through the real fuzzLocation path, so seeded data exercises the
 * exact same privacy code as production.
 *
 * Idempotent: wipes every table and rebuilds. Refuses to if the database holds
 * any account that isn't demo data, unless run with --force.
 */
import env from "@next/env";

env.loadEnvConfig(process.cwd());

const { db } = await import("@/db");
const { and, ne, notLike } = await import("drizzle-orm");
const { conversations, friendships, invites, messages, userLocations, users } =
  await import("@/db/schema");
const { AVATAR_ICON_NAMES } = await import("@/lib/avatar");
const { hashPassword } = await import("@/lib/password");
const { topCities } = await import("@/lib/geo/cities");
const { describeLocation } = await import("@/lib/geo/cities");
const { fuzzLocation } = await import("@/lib/geo/fuzz");

const DEMO_EMAIL = "demo@friends.app";
const DEMO_PASSWORD = "demo1234";
const FRIEND_COUNT = 100;
const NON_SHARING_COUNT = 15;
const INCOMING_REQUESTS = 8;
const OUTGOING_REQUESTS = 4;

// Deterministic PRNG so reseeding produces the same world.
function makeRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}
const random = makeRandom(20260801);

const FIRST_NAMES = [
  "Ada",
  "Bruno",
  "Chiara",
  "Diego",
  "Elif",
  "Farid",
  "Greta",
  "Hana",
  "Ivan",
  "Jun",
  "Kaya",
  "Liam",
  "Maya",
  "Nils",
  "Olu",
  "Priya",
  "Quinn",
  "Rosa",
  "Samir",
  "Tara",
  "Ugo",
  "Vera",
  "Wren",
  "Xiomara",
  "Yusuf",
  "Zoe",
  "Anya",
  "Bo",
  "Cleo",
  "Dmitri",
  "Esme",
  "Felix",
  "Gabriela",
  "Henrik",
  "Ines",
  "Jonas",
  "Kenji",
  "Lucia",
  "Mateo",
  "Noor",
  "Otto",
  "Pia",
  "Rafa",
  "Sena",
  "Tomas",
  "Uma",
  "Viktor",
  "Wei",
  "Yara",
  "Zane",
];

const LAST_NAMES = [
  "Adeyemi",
  "Bauer",
  "Costa",
  "Dubois",
  "Eriksen",
  "Ferrari",
  "Gonzalez",
  "Haddad",
  "Ivanova",
  "Jensen",
  "Kowalski",
  "Lindqvist",
  "Moreau",
  "Nakamura",
  "Okonkwo",
  "Petrov",
  "Quintero",
  "Rossi",
  "Silva",
  "Tanaka",
  "Ustinov",
  "Vargas",
  "Weber",
  "Xu",
  "Yilmaz",
  "Zhang",
  "Novak",
  "Fischer",
  "Marino",
  "Almeida",
];

const BIOS = [
  "Chasing good coffee and long train rides.",
  "Trail runner. Occasional baker.",
  "Building things on the internet.",
  "Somewhere between two time zones.",
  "Film photography and slow mornings.",
  "Cartographer by accident.",
  "Always up for a swim.",
  "Learning to sail, badly.",
  "Notebook collector.",
  "On a very long walk.",
  null,
  null,
];

const CHAT_SNIPPETS = [
  "hey! how's the new place treating you?",
  "just saw you moved on the map 👀",
  "we should catch up properly soon",
  "I'm around next month if you're still there",
  "that photo you sent was unreal",
  "flight lands Thursday — coffee?",
  "you would love it here, it's freezing",
  "ok but have you tried the bakery on the corner",
  "sorry, been off the grid for a week",
  "sending you something in the post",
  "how far are you from the coast?",
  "miss you! say hi to everyone",
];

function pick<T>(items: T[]): T {
  return items[Math.floor(random() * items.length)];
}

function jitterAround(lat: number, lon: number) {
  // Spread demo friends a little around each city so they don't stack exactly.
  const latSpread = (random() - 0.5) * 0.5;
  const lonSpread = (random() - 0.5) * 0.7;
  return {
    lat: Math.max(-85, Math.min(85, lat + latSpread)),
    lon: lon + lonSpread,
  };
}

/** Guards against pointing DATABASE_URL at production by mistake. */
async function assertOnlyDemoData() {
  if (process.argv.includes("--force")) return;
  const [real] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(ne(users.email, DEMO_EMAIL), notLike(users.email, "%@example.com")),
    )
    .limit(1);
  if (!real) return;
  console.error(
    "[seed] This database has real accounts, and seeding deletes everything.\n" +
      "       Check DATABASE_URL, or run `npm run seed -- --force` to wipe it.",
  );
  process.exit(1);
}

async function main() {
  await assertOnlyDemoData();

  console.log("[seed] clearing existing data");
  // Order matters: children before parents, even with cascades on.
  await db.delete(messages);
  await db.delete(conversations);
  await db.delete(invites);
  await db.delete(friendships);
  await db.delete(userLocations);
  await db.delete(users);

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  console.log("[seed] creating demo account");
  const [demo] = await db
    .insert(users)
    .values({
      email: DEMO_EMAIL,
      emailVerifiedAt: new Date(),
      username: "demo",
      displayName: "Demo Explorer",
      passwordHash,
      avatarSeed: "demo-explorer",
      bio: "This is you. Wander the globe.",
    })
    .returning({ id: users.id });

  // Demo user starts in Lisbon.
  await placeUser(demo.id, 38.7223, -9.1393);

  const cities = topCities(220);
  const totalPeople = FRIEND_COUNT + INCOMING_REQUESTS + OUTGOING_REQUESTS;
  const usedUsernames = new Set<string>(["demo"]);

  console.log(`[seed] creating ${totalPeople} people`);
  const people: Array<{ id: string; displayName: string }> = [];

  for (let i = 0; i < totalPeople; i++) {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    const displayName = `${first} ${last}`;

    let username = `${first}${last}`.toLowerCase().replace(/[^a-z0-9]/g, "");
    let suffix = 1;
    while (usedUsernames.has(username)) username = `${username}${++suffix}`;
    usedUsernames.add(username);

    const [person] = await db
      .insert(users)
      .values({
        email: `${username}@example.com`,
        emailVerifiedAt: new Date(),
        username,
        displayName,
        passwordHash,
        avatarSeed: `${username}-${i}`,
        // One in three hasn't picked an icon, so initials show up too.
        avatarIcon:
          i % 3 === 0 ? null : AVATAR_ICON_NAMES[i % AVATAR_ICON_NAMES.length],
        bio: pick(BIOS),
      })
      .returning({ id: users.id });

    const city = cities[i % cities.length];
    const spot = jitterAround(city.lat, city.lon);
    // The last NON_SHARING_COUNT friends keep sharing off, so the toggle has
    // something visible to prove.
    const sharing = !(
      i < FRIEND_COUNT && i >= FRIEND_COUNT - NON_SHARING_COUNT
    );
    await placeUser(person.id, spot.lat, spot.lon, sharing);

    people.push({ id: person.id, displayName });
  }

  console.log("[seed] connecting friends");
  const friends = people.slice(0, FRIEND_COUNT);
  for (const friend of friends) {
    // A single roll decides direction, so both ends of the pair stay distinct.
    const demoAsked = random() > 0.5;
    await db.insert(friendships).values({
      requesterId: demoAsked ? demo.id : friend.id,
      addresseeId: demoAsked ? friend.id : demo.id,
      status: "accepted",
      respondedAt: new Date(),
    });
  }

  const incoming = people.slice(FRIEND_COUNT, FRIEND_COUNT + INCOMING_REQUESTS);
  for (const person of incoming) {
    await db.insert(friendships).values({
      requesterId: person.id,
      addresseeId: demo.id,
      status: "pending",
    });
  }

  const outgoing = people.slice(FRIEND_COUNT + INCOMING_REQUESTS);
  for (const person of outgoing) {
    await db.insert(friendships).values({
      requesterId: demo.id,
      addresseeId: person.id,
      status: "pending",
    });
  }

  console.log("[seed] writing chat history");
  const chatPartners = friends.slice(0, 6);
  for (const [index, partner] of chatPartners.entries()) {
    const [a, b] =
      demo.id < partner.id ? [demo.id, partner.id] : [partner.id, demo.id];
    const [conversation] = await db
      .insert(conversations)
      .values({ userAId: a, userBId: b })
      .returning({ id: conversations.id });

    const messageCount = 3 + Math.floor(random() * 5);
    let when = Date.now() - (index + 1) * 36 * 60 * 60 * 1000;

    for (let m = 0; m < messageCount; m++) {
      const fromDemo = random() > 0.5;
      when += Math.floor(random() * 90 * 60 * 1000) + 60_000;
      await db.insert(messages).values({
        conversationId: conversation.id,
        senderId: fromDemo ? demo.id : partner.id,
        body: pick(CHAT_SNIPPETS),
        createdAt: new Date(when),
        // Leave the two most recent conversations unread so the badge shows.
        readAt: fromDemo || index >= 2 ? new Date(when) : null,
      });
    }
  }

  console.log("");
  console.log("  Seed complete.");
  console.log(`  Sign in with  ${DEMO_EMAIL}  /  ${DEMO_PASSWORD}`);
  console.log(
    `  ${FRIEND_COUNT} friends (${NON_SHARING_COUNT} not sharing), ` +
      `${INCOMING_REQUESTS} incoming and ${OUTGOING_REQUESTS} outgoing requests.`,
  );
  console.log("");
}

async function placeUser(
  userId: string,
  lat: number,
  lon: number,
  sharing = true,
) {
  // The real privacy path — nothing precise is ever written.
  const fuzzed = fuzzLocation({ lat, lon }, userId);
  await db.insert(userLocations).values({
    userId,
    lat: fuzzed.lat,
    lon: fuzzed.lon,
    label: describeLocation(fuzzed.lat, fuzzed.lon),
    sharing,
    updatedAt: new Date(
      Date.now() - Math.floor(random() * 5 * 24 * 60 * 60 * 1000),
    ),
  });
}

await main();
process.exit(0);
