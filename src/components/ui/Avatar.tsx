"use client";

import type { CSSProperties } from "react";

const PALETTES = [
  "from-indigo-500 to-violet-500",
  "from-emerald-500 to-teal-500",
  "from-sky-500 to-cyan-500",
  "from-amber-500 to-orange-500",
  "from-rose-500 to-pink-500",
  "from-fuchsia-500 to-purple-500",
];

const SIZES = {
  sm: "h-9 w-9 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-14 w-14 text-lg",
  xl: "h-20 w-20 text-2xl",
} as const;

interface AvatarProps {
  name: string;
  size?: keyof typeof SIZES;
  online?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Builds one or two uppercase initials from a display name. */
const initialsFor = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

/** Picks a stable gradient palette based on the name. */
const paletteFor = (name: string): string => {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = name.charCodeAt(index) + ((hash << 5) - hash);
  }

  return PALETTES[Math.abs(hash) % PALETTES.length];
};

/** Displays a colourful initials avatar with an optional presence dot. */
const Avatar = ({
  name,
  size = "md",
  online,
  className = "",
  style,
}: AvatarProps) => {
  return (
    <div className={`relative inline-flex shrink-0 ${className}`} style={style}>
      <div
        className={`flex items-center justify-center rounded-full bg-gradient-to-br font-semibold text-white shadow-inner ring-2 ring-white/10 ${paletteFor(
          name,
        )} ${SIZES[size]}`}
        aria-hidden="true"
      >
        {initialsFor(name)}
      </div>

      {online !== undefined && (
        <span
          className={`absolute bottom-0 right-0 block h-3 w-3 rounded-full border-2 border-slate-900 ${
            online ? "bg-emerald-400" : "bg-slate-500"
          }`}
          title={online ? "Online" : "Offline"}
        />
      )}
    </div>
  );
};

export default Avatar;
