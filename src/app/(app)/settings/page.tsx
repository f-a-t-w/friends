import { getMyLocation } from "@/lib/locations";
import { requireSession } from "@/lib/session";
import { getUserById } from "@/lib/users";
import { AccountSection } from "./account-section";
import { LocationSection } from "./location-section";
import { ProfileSection } from "./profile-section";

export const metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const session = await requireSession();
  const [user, location, { welcome }] = await Promise.all([
    getUserById(session.user.id),
    getMyLocation(session.user.id),
    searchParams,
  ]);

  if (!user) return null;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
          <p className="text-[13px] text-muted">
            {welcome
              ? "Welcome aboard. Set your location to appear on the map."
              : "Your profile, your location and who can see it."}
          </p>
        </header>

        <ProfileSection
          displayName={user.displayName}
          username={user.username}
          bio={user.bio}
          avatarSeed={user.avatarSeed}
        />

        <LocationSection
          initialLocation={
            location?.lat != null && location.lon != null
              ? {
                  lat: location.lat,
                  lon: location.lon,
                  label: location.label,
                  updatedAt: location.updatedAt.getTime(),
                }
              : null
          }
          initialSharing={location?.sharing ?? true}
        />

        <AccountSection email={user.email} />
      </div>
    </div>
  );
}
