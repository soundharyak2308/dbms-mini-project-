interface RoomVisualProps {
  roomType: string;
  roomId: number;
}

const PALETTES: Record<string, { bg: string; accent: string; window: string; label: string }> = {
  Single: {
    bg: 'from-slate-800 via-slate-900 to-obsidian',
    accent: '#DDC07E',
    window: '#334155',
    label: 'Atelier Wing',
  },
  Double: {
    bg: 'from-stone-800 via-neutral-900 to-slate-950',
    accent: '#E2B86B',
    window: '#44403C',
    label: 'Park View',
  },
  Deluxe: {
    bg: 'from-slate-900 via-indigo-950 to-obsidian',
    accent: '#D4A853',
    window: '#312E81',
    label: 'Corner Residence',
  },
  Suite: {
    bg: 'from-zinc-900 via-slate-900 to-stone-950',
    accent: '#F0D395',
    window: '#3F3F46',
    label: 'Executive Salon',
  },
  Penthouse: {
    bg: 'from-obsidian via-amber-950/70 to-slate-950',
    accent: '#F5E0B5',
    window: '#78350F',
    label: 'Skyline Terrace',
  },
};

export function RoomVisual({ roomType, roomId }: RoomVisualProps) {
  const theme = PALETTES[roomType] || PALETTES.Double;

  return (
    <div className={`relative h-44 w-full overflow-hidden bg-gradient-to-br ${theme.bg}`}>
      {/* Architectural minimalist room elevation SVG */}
      <svg
        viewBox="0 0 400 180"
        className="h-full w-full opacity-90"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`glow-${roomId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={theme.accent} stopOpacity="0.28" />
            <stop offset="100%" stopColor={theme.accent} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {/* Floor horizon */}
        <line x1="0" y1="142" x2="400" y2="142" stroke={theme.accent} strokeOpacity="0.25" strokeWidth="1" />
        {/* Tall panoramic window */}
        <rect
          x="220"
          y="22"
          width="144"
          height="102"
          rx="4"
          fill={`url(#glow-${roomId})`}
          stroke={theme.accent}
          strokeOpacity="0.35"
          strokeWidth="1.2"
        />
        <line x1="292" y1="22" x2="292" y2="124" stroke={theme.accent} strokeOpacity="0.2" />
        <line x1="220" y1="73" x2="364" y2="73" stroke={theme.accent} strokeOpacity="0.2" />
        {/* Headboard & bed silhouette */}
        <rect x="34" y="84" width="128" height="46" rx="3" fill={theme.accent} fillOpacity="0.14" stroke={theme.accent} strokeOpacity="0.45" />
        <rect x="28" y="108" width="140" height="34" rx="4" fill={theme.accent} fillOpacity="0.22" stroke={theme.accent} strokeOpacity="0.6" />
        <rect x="44" y="96" width="44" height="14" rx="3" fill={theme.accent} fillOpacity="0.45" />
        <rect x="98" y="96" width="44" height="14" rx="3" fill={theme.accent} fillOpacity="0.45" />
        {/* Pendant light */}
        <line x1="184" y1="0" x2="184" y2="54" stroke={theme.accent} strokeOpacity="0.45" strokeWidth="1" />
        <circle cx="184" cy="58" r="7" fill={theme.accent} fillOpacity="0.7" />
        <circle cx="184" cy="58" r="18" fill={theme.accent} fillOpacity="0.12" />
      </svg>

      {/* Top badges */}
      <div className="absolute inset-x-4 top-3.5 flex items-center justify-between">
        <span className="rounded-md bg-black/40 px-2.5 py-1 font-mono text-xs font-medium text-gold-200 backdrop-blur-sm">
          Room #{roomId}
        </span>
        <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-gold-200/80">
          {theme.label}
        </span>
      </div>

      {/* Bottom room type title */}
      <div className="absolute inset-x-4 bottom-3 flex items-end justify-between">
        <span className="font-display text-2xl font-semibold tracking-wide text-white">
          {roomType}
        </span>
      </div>
    </div>
  );
}
