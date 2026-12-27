interface TigerPadlockProps {
  unlocked?: boolean;
}

/** Golden Christmas Padlock SVG with tiny cute striped tiger ears ("Hổ con"). */
export function TigerPadlockSvg({ unlocked = false }: TigerPadlockProps) {
  return (
    <svg
      viewBox="0 0 120 128"
      className="h-24 w-24 drop-shadow-[0_0_22px_rgba(229,185,111,0.38)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="padlockGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF3D1" />
          <stop offset="45%" stopColor="#E5B96F" />
          <stop offset="100%" stopColor="#9F722C" />
        </linearGradient>
        <linearGradient id="shackleGold" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#C89648" />
          <stop offset="50%" stopColor="#FFF5D9" />
          <stop offset="100%" stopColor="#B38036" />
        </linearGradient>
      </defs>

      {/* Shackle */}
      <g
        style={{
          transform: unlocked ? 'translateY(-11px) rotate(16deg)' : 'translateY(0px) rotate(0deg)',
          transformOrigin: '80px 54px',
          transition: 'transform 0.65s cubic-bezier(0.34, 1.56, 0.64, 1)',
        }}
      >
        <path
          d="M39 56 V36 C39 22 48 14 60 14 C72 14 81 22 81 36 V56"
          fill="none"
          stroke="url(#shackleGold)"
          strokeWidth="8.5"
          strokeLinecap="round"
        />
      </g>

      {/* Tiny cute tiger ears peeking from top corners of padlock body */}
      <g>
        {/* Left tiger ear */}
        <path
          d="M25 60 C20 44 30 37 42 48 Z"
          fill="#E5A253"
          stroke="#FFF3D1"
          strokeWidth="1.4"
        />
        <path d="M28 55 C26 47 31 43 38 49 Z" fill="#F6C5AF" />
        <path d="M24 47 L29 49 M23 51 L28 52" stroke="#5A2E14" strokeWidth="1.4" strokeLinecap="round" />

        {/* Right tiger ear */}
        <path
          d="M95 60 C100 44 90 37 78 48 Z"
          fill="#E5A253"
          stroke="#FFF3D1"
          strokeWidth="1.4"
        />
        <path d="M92 55 C94 47 89 43 82 49 Z" fill="#F6C5AF" />
        <path d="M96 47 L91 49 M97 51 L92 52" stroke="#5A2E14" strokeWidth="1.4" strokeLinecap="round" />
      </g>

      {/* Padlock body */}
      <rect
        x="24"
        y="50"
        width="72"
        height="62"
        rx="18"
        fill="url(#padlockGold)"
        stroke="#FFF7F1"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      {/* Inner engraved border */}
      <rect
        x="30"
        y="56"
        width="60"
        height="50"
        rx="13"
        fill="none"
        stroke="#6B4716"
        strokeOpacity="0.35"
        strokeWidth="1.2"
      />

      {/* Subtle cute tiger whisker marks on padlock cheeks */}
      <path
        d="M34 79 L40 80 M34 84 L40 84 M86 79 L80 80 M86 84 L80 84"
        stroke="#7A4E18"
        strokeOpacity="0.45"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Heart keyhole */}
      <path
        d="M60 79 C60 75.5 55 73.5 53.5 76.8 C52 80 56 83.5 60 86.8 C64 83.5 68 80 66.5 76.8 C65 73.5 60 75.5 60 79 Z"
        fill="#5E1422"
      />
      <path d="M58.3 84.5 L56.8 96 H63.2 L61.7 84.5 Z" fill="#5E1422" />

      {/* Festive holly leaves & berries at top-right of lock */}
      <path
        d="M78 52 C83 46 90 48 89 54 C85 55 81 55 78 52 Z"
        fill="#1E6B52"
        stroke="#A7F3D0"
        strokeOpacity="0.4"
        strokeWidth="0.8"
      />
      <path
        d="M77 53 C78 60 84 62 88 58 C84 55 81 54 77 53 Z"
        fill="#16533F"
      />
      <circle cx="77" cy="53" r="2.6" fill="#C92A42" />
      <circle cx="80.5" cy="55.2" r="2.2" fill="#E63E58" />
    </svg>
  );
}

interface ChristmasOrnamentProps {
  variant: 'pine' | 'burgundy';
  showLegs?: boolean;
  mood?: 'idle' | 'panic' | 'happy';
}

/** Interactive Christmas Ornament Bauble SVG that sprouts animated cute legs! */
export function ChristmasOrnamentSvg({
  variant,
  showLegs = false,
  mood = 'idle',
}: ChristmasOrnamentProps) {
  const isPine = variant === 'pine';
  const gradId = isPine ? 'ornamentPineGrad' : 'ornamentBurgundyGrad';

  return (
    <svg
      viewBox="0 0 96 118"
      className="h-24 w-20 overflow-visible drop-shadow-[0_10px_20px_rgba(0,0,0,0.48)]"
      aria-hidden="true"
    >
      <defs>
        {isPine ? (
          <radialGradient id={gradId} cx="34%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#4CC39A" />
            <stop offset="48%" stopColor="#1B6B50" />
            <stop offset="100%" stopColor="#0B3325" />
          </radialGradient>
        ) : (
          <radialGradient id={gradId} cx="34%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#F06D82" />
            <stop offset="48%" stopColor="#9E2A3B" />
            <stop offset="100%" stopColor="#4D0F1A" />
          </radialGradient>
        )}
      </defs>

      {/* Hanging ring & golden crown cap */}
      <circle cx="48" cy="11" r="6" fill="none" stroke="#E5B96F" strokeWidth="2.2" />
      <rect x="39" y="16" width="18" height="8" rx="2.5" fill="#E5B96F" />
      <path d="M39 22 L42 18 L45 22 L48 18 L51 22 L54 18 L57 22" stroke="#8C6120" strokeWidth="1" fill="none" />

      {/* Main ornament sphere */}
      <circle
        cx="48"
        cy="54"
        r="31"
        fill={`url(#${gradId})`}
        stroke="#E5B96F"
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />

      {/* Specular glass reflection */}
      <ellipse
        cx="36"
        cy="40"
        rx="7.5"
        ry="12"
        transform="rotate(-26 36 40)"
        fill="#FFF7F1"
        fillOpacity="0.28"
      />

      {/* Subtle decorative gold band / face reaction */}
      {mood === 'idle' && (
        <g opacity="0.72">
          <path
            d="M20 54 Q48 63 76 54"
            fill="none"
            stroke="#E5B96F"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          {isPine ? (
            <path d="M48 45 L48 61 M40 53 L56 53 M42.5 47.5 L53.5 58.5 M53.5 47.5 L42.5 58.5" stroke="#FFF7F1" strokeWidth="1.3" strokeLinecap="round" />
          ) : (
            <path
              d="M48 60 C48 60 39 54 39 48.5 C39 45.5 42 44 44.8 45.5 C46.5 46.4 48 48.2 48 48.2 C48 48.2 49.5 46.4 51.2 45.5 C54 44 57 45.5 57 48.5 C57 54 48 60 48 60 Z"
              fill="#FFE4E8"
            />
          )}
        </g>
      )}

      {mood === 'panic' && (
        <g>
          {/* Panicked cute eyes + wavy mouth + sweat drop */}
          <circle cx="39" cy="50" r="3.2" fill="#FFF7F1" />
          <circle cx="57" cy="50" r="3.2" fill="#FFF7F1" />
          <circle cx="38.2" cy="50" r="1.4" fill="#100A14" />
          <circle cx="56.2" cy="50" r="1.4" fill="#100A14" />
          <path d="M41 61 Q44.5 57 48 61 T55 61" fill="none" stroke="#FFF7F1" strokeWidth="2" strokeLinecap="round" />
          <path d="M68 38 C71 43 71 46 68 47 C65 46 65 43 68 38 Z" fill="#9FD8FF" />
        </g>
      )}

      {mood === 'happy' && (
        <g>
          {/* Joyful curved eyes + blushing cheeks + happy smile */}
          <path d="M35 50 Q39 45 43 50" fill="none" stroke="#FFF7F1" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M53 50 Q57 45 61 50" fill="none" stroke="#FFF7F1" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="34" cy="55" rx="3.8" ry="2.2" fill="#FFB3C1" fillOpacity="0.7" />
          <ellipse cx="62" cy="55" rx="3.8" ry="2.2" fill="#FFB3C1" fillOpacity="0.7" />
          <path d="M43 57 Q48 63 53 57" fill="none" stroke="#FFF7F1" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {/* Sprouted animated little boots/legs */}
      {showLegs && (
        <g>
          <g className="animate-leg-left" style={{ transformOrigin: '40px 83px' }}>
            <path d="M40 83 L36 104 L28 105" fill="none" stroke="#E5B96F" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <g className="animate-leg-right" style={{ transformOrigin: '56px 83px' }}>
            <path d="M56 83 L60 104 L68 105" fill="none" stroke="#E5B96F" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      )}
    </svg>
  );
}

/** Tiny peeking cute tiger cub SVG ("Hổ con") gripping the Polaroid corner. */
export function PeekingTigerCubSvg() {
  return (
    <svg viewBox="0 0 88 64" className="h-14 w-20 drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]" aria-hidden="true">
      {/* Ears */}
      <circle cx="23" cy="20" r="10" fill="#E89B4C" stroke="#5A2D12" strokeWidth="1.5" />
      <circle cx="23" cy="20" r="5.2" fill="#FAD2C0" />
      <circle cx="65" cy="20" r="10" fill="#E89B4C" stroke="#5A2D12" strokeWidth="1.5" />
      <circle cx="65" cy="20" r="5.2" fill="#FAD2C0" />

      {/* Head */}
      <ellipse cx="44" cy="36" rx="26" ry="21" fill="#F2AA5C" stroke="#5A2D12" strokeWidth="1.5" />

      {/* Forehead tiger stripes */}
      <path
        d="M44 17 V25 M38 19 L40 25 M50 19 L48 25"
        stroke="#5A2D12"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      {/* Cheek stripes */}
      <path
        d="M20 35 L26 36 M21 40 L26 40 M68 35 L62 36 M67 40 L62 40"
        stroke="#5A2D12"
        strokeWidth="1.8"
        strokeLinecap="round"
      />

      {/* Muzzle & rosy cheeks */}
      <ellipse cx="44" cy="42" rx="11" ry="7.5" fill="#FFF7F1" />
      <ellipse cx="30" cy="41" rx="4.2" ry="2.5" fill="#F497A9" fillOpacity="0.7" />
      <ellipse cx="58" cy="41" rx="4.2" ry="2.5" fill="#F497A9" fillOpacity="0.7" />

      {/* Sparkling eyes & tiny nose */}
      <circle cx="34" cy="35" r="2.6" fill="#2A1408" />
      <circle cx="33.2" cy="34.2" r="0.9" fill="#FFF7F1" />
      <circle cx="54" cy="35" r="2.6" fill="#2A1408" />
      <circle cx="53.2" cy="34.2" r="0.9" fill="#FFF7F1" />
      <path d="M41.5 39.5 Q44 38 46.5 39.5 Q44 42.5 41.5 39.5 Z" fill="#D96B78" />
      <path d="M40.5 43 Q44 45.5 47.5 43" fill="none" stroke="#5A2D12" strokeWidth="1.5" strokeLinecap="round" />

      {/* Little paws resting on the Polaroid edge */}
      <ellipse cx="26" cy="54" rx="7.5" ry="5.2" fill="#FFF7F1" stroke="#5A2D12" strokeWidth="1.4" />
      <ellipse cx="62" cy="54" rx="7.5" ry="5.2" fill="#FFF7F1" stroke="#5A2D12" strokeWidth="1.4" />
    </svg>
  );
}

/** Graceful romantic winter portrait SVG fallback inside the Polaroid if COUPLE_PHOTO_URL is missing. */
export function RomanticPortraitFallbackSvg() {
  return (
    <svg viewBox="0 0 320 220" className="h-full w-full object-cover" aria-hidden="true">
      <defs>
        <linearGradient id="polaroidSky" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#0D102A" />
          <stop offset="58%" stopColor="#2D1028" />
          <stop offset="100%" stopColor="#140818" />
        </linearGradient>
        <radialGradient id="polaroidMoon" cx="50%" cy="42%" r="48%">
          <stop offset="0%" stopColor="#FFF8E6" />
          <stop offset="32%" stopColor="#F5D89A" stopOpacity="0.85" />
          <stop offset="68%" stopColor="#F2B5C4" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#2D1028" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="220" fill="url(#polaroidSky)" />
      <circle cx="160" cy="96" r="95" fill="url(#polaroidMoon)" />

      {/* Stars */}
      <circle cx="48" cy="36" r="1.3" fill="#FFF7F1" opacity="0.8" />
      <circle cx="88" cy="24" r="1" fill="#FFF7F1" opacity="0.6" />
      <circle cx="242" cy="30" r="1.5" fill="#FFF7F1" opacity="0.85" />
      <circle cx="278" cy="54" r="1.1" fill="#FFF7F1" opacity="0.65" />
      <circle cx="62" cy="78" r="1" fill="#E5B96F" opacity="0.7" />
      <circle cx="262" cy="86" r="1.2" fill="#E5B96F" opacity="0.7" />

      {/* Floating heart */}
      <path
        d="M160 66 C160 66 150 58 150 52 C150 48.5 153 46.5 156.2 48 C158.2 49 160 51.2 160 51.2 C160 51.2 161.8 49 163.8 48 C167 46.5 170 48.5 170 52 C170 58 160 66 160 66 Z"
        fill="#F06D82"
      />

      {/* Couple silhouettes leaning together */}
      <g fill="#12091A" stroke="#F5D89A" strokeOpacity="0.45" strokeWidth="1.2">
        {/* Her */}
        <ellipse cx="116" cy="224" rx="52" ry="58" />
        <ellipse cx="134" cy="122" rx="22" ry="26" />
        <path d="M114 122 C104 140 104 166 116 178 C126 168 128 148 126 132 Z" />
        {/* Him */}
        <ellipse cx="204" cy="224" rx="56" ry="64" />
        <ellipse cx="186" cy="114" rx="23" ry="28" />
      </g>
    </svg>
  );
}

/** Embossed burgundy heart wax seal SVG for Chapter 3's Christmas envelope. */
export function WaxSealSvg() {
  return (
    <svg
      viewBox="0 0 92 92"
      className="h-20 w-20 drop-shadow-[0_10px_22px_rgba(0,0,0,0.6)] transition-transform duration-300 group-hover:scale-108"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="waxBurgundy" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#D1475B" />
          <stop offset="52%" stopColor="#9E2A3B" />
          <stop offset="100%" stopColor="#58111C" />
        </radialGradient>
      </defs>
      {/* Organic melted wax outer rim */}
      <path
        d="M46 6 C57 5 66 10 74 17 C82 24 87 35 86 46 C85 58 81 69 73 76 C64 83 56 87 45 86 C34 85 23 82 16 74 C9 66 5 56 6 45 C7 34 11 23 19 16 C27 9 35 7 46 6 Z"
        fill="url(#waxBurgundy)"
        stroke="#E5B96F"
        strokeOpacity="0.45"
        strokeWidth="1.4"
      />
      <circle
        cx="46"
        cy="46"
        r="29"
        fill="none"
        stroke="#E5B96F"
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />
      {/* Raised antique-gold heart emblem */}
      <path
        d="M46 62 C46 62 29 50.5 29 39.5 C29 33.8 33.8 30 39 32 C42.4 33.3 46 37 46 37 C46 37 49.6 33.3 53 32 C58.2 30 63 33.8 63 39.5 C63 50.5 46 62 46 62 Z"
        fill="#E5B96F"
        fillOpacity="0.9"
      />
    </svg>
  );
}

/** Peaceful sleeping tiger cub curled under pine branches & stars for Chapter 5 keepsake card. */
export function SleepingTigerUnderPineSvg() {
  return (
    <svg viewBox="0 0 220 92" className="mx-auto h-20 w-48" aria-hidden="true">
      {/* Pine boughs arcing overhead */}
      <path
        d="M18 26 Q72 8 122 22 M202 26 Q148 8 104 22"
        fill="none"
        stroke="#276E55"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M32 22 L22 30 M46 19 L36 28 M62 17 L54 26 M78 17 L72 25 M188 22 L198 30 M174 19 L184 28 M158 17 L166 26 M142 17 L148 25"
        stroke="#3AA37E"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Hanging tiny gold star */}
      <line x1="110" y1="14" x2="110" y2="27" stroke="#E5B96F" strokeWidth="1" />
      <path
        d="M110 25 L112 30 L117 30.5 L113 33.8 L114.3 39 L110 36 L105.7 39 L107 33.8 L103 30.5 L108 30 Z"
        fill="#F5D89A"
      />

      {/* Soft snow cushion */}
      <ellipse cx="110" cy="76" rx="64" ry="9" fill="#FFF7F1" fillOpacity="0.12" />

      {/* Curled sleeping tiger cub body */}
      <ellipse cx="114" cy="66" rx="34" ry="17" fill="#E89B4C" stroke="#5A2D12" strokeWidth="1.4" />
      {/* Back stripes */}
      <path
        d="M112 49 C114 55 114 60 112 64 M123 50 C125 56 125 60 123 64 M133 53 C135 58 134 62 132 65"
        stroke="#5A2D12"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
      {/* Curled striped tail */}
      <path
        d="M145 69 C160 69 162 56 150 55"
        fill="none"
        stroke="#E89B4C"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path d="M156 64 L159 61 M152 56 L154 53" stroke="#5A2D12" strokeWidth="2" strokeLinecap="round" />

      {/* Sleeping head resting on front paws */}
      <circle cx="84" cy="54" r="7" fill="#E89B4C" stroke="#5A2D12" strokeWidth="1.3" />
      <circle cx="104" cy="52" r="7" fill="#E89B4C" stroke="#5A2D12" strokeWidth="1.3" />
      <ellipse cx="93" cy="64" rx="18" ry="14" fill="#F2AA5C" stroke="#5A2D12" strokeWidth="1.4" />
      {/* Closed peaceful eyes */}
      <path d="M84 63 Q87.5 66 91 63 M96 63 Q99.5 66 103 63" fill="none" stroke="#5A2D12" strokeWidth="1.8" strokeLinecap="round" />
      <ellipse cx="83" cy="67" rx="3" ry="1.8" fill="#F497A9" fillOpacity="0.65" />
      <ellipse cx="104" cy="67" rx="3" ry="1.8" fill="#F497A9" fillOpacity="0.65" />
      {/* Little Zzz */}
      <text x="62" y="45" fill="#E5B96F" fontSize="9" fontFamily="Cormorant Garamond, serif" fontStyle="italic" opacity="0.85">
        z z
      </text>
    </svg>
  );
}
