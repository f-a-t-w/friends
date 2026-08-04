/**
 * Deterministic avatars: a two-tone gradient disc with initials, derived
 * entirely from a seed string. No uploads, no storage, no network — the same
 * math runs as inline SVG in the DOM and as a canvas painting on globe markers.
 *
 * Isomorphic: no server-only imports, safe in client components.
 */

function hash(seed: string): number {
  // FNV-1a, 32-bit.
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export type AvatarColors = { from: string; to: string; ring: string };

export function avatarColors(seed: string): AvatarColors {
  const h = hash(seed);
  // Steer clear of muddy yellow-greens (60-110) so every avatar reads well on
  // the dark globe.
  const hue = (h % 300) + 200;
  const hueA = hue % 360;
  const hueB = (hueA + 38) % 360;
  return {
    from: `hsl(${hueA} 72% 62%)`,
    to: `hsl(${hueB} 68% 45%)`,
    ring: `hsl(${hueA} 80% 72%)`,
  };
}

export function initials(displayName: string): string {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function generateAvatarSeed(): string {
  return Math.random().toString(36).slice(2, 10);
}
