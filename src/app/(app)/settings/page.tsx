import { getMyLocation } from "@/lib/locations";
import { requireSession } from "@/lib/session";
import { getUserById } from "@/lib/users";
import { PanelHeader } from "../panel";
import { AccountSection } from "./account-section";
import { LocationSection } from "./location-section";
import { MarkerSection } from "./marker-section";
import { ProfileSection } from "./profile-section";
import { SignOut } from "./sign-out";

export const metadata = { title: "You" };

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
    <>
      <PanelHeader title="You" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {welcome && (
          <p className="mx-5 mb-4 rounded-lg bg-accent-soft px-3.5 py-2.5">
            Welcome aboard. Set your location to appear on the map.
          </p>
        )}

        <MarkerSection
          displayName={user.displayName}
          username={user.username}
          avatarSeed={user.avatarSeed}
          avatarIcon={user.avatarIcon}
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
          defaultOpen={Boolean(welcome)}
        />

        <ProfileSection
          displayName={user.displayName}
          username={user.username}
          bio={user.bio}
        />

        <AccountSection
          email={user.email}
          emailVerified={user.emailVerifiedAt !== null}
        />
      </div>
      <SignOut />
    </>
  );
}
