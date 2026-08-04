import { avatarColors, initials } from "@/lib/avatar";

type Props = {
  seed: string;
  name: string;
  size?: number;
  className?: string;
  ring?: boolean;
};

/**
 * Inline SVG so avatars cost zero network requests and render identically on
 * the server and client.
 */
export function Avatar({ seed, name, size = 40, className, ring }: Props) {
  const colors = avatarColors(seed);
  const gradientId = `av-${seed.replace(/[^a-zA-Z0-9]/g, "")}`;
  const text = initials(name);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      role="img"
      aria-label={name}
    >
      <title>{name}</title>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={colors.from} />
          <stop offset="100%" stopColor={colors.to} />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill={`url(#${gradientId})`} />
      {ring && (
        <circle
          cx="50"
          cy="50"
          r="47"
          fill="none"
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="3"
        />
      )}
      <text
        x="50"
        y="50"
        textAnchor="middle"
        dominantBaseline="central"
        fill="rgba(255,255,255,0.95)"
        fontSize={text.length > 1 ? 38 : 46}
        fontWeight="600"
        fontFamily="var(--font-geist-sans), system-ui, sans-serif"
        letterSpacing="1"
      >
        {text}
      </text>
    </svg>
  );
}
