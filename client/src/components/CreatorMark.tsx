import { useLocation } from 'react-router-dom';

/**
 * Personal creator signature mark — "S + Swan" pure minimalist outline SVG by Shweta.
 * Clean outline with zero shadow/container, sitting quietly behind UI layers (z-10).
 * Automatically shifts to bottom-right on Chef/Admin sidebar portals so it never overlaps the sidebar.
 */
export default function CreatorMark() {
  const { pathname } = useLocation();
  const hasLeftSidebar = pathname.startsWith('/app/chef') || pathname.startsWith('/app/admin');

  const positionClass = hasLeftSidebar
    ? 'bottom-20 lg:bottom-4 right-4 lg:right-5'
    : 'bottom-20 lg:bottom-4 left-3.5 lg:left-4';

  return (
    <div
      className={`no-print fixed ${positionClass} z-10 group select-none pointer-events-none`}
      aria-label="by Shweta"
    >
      <div className="flex flex-col items-center pointer-events-auto">
        <div
          className="text-[var(--color-primary)] opacity-85 group-hover:opacity-100 transition-all duration-300 group-hover:scale-105"
          title="by Shweta"
        >
          <svg
            viewBox="0 0 220 190"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-10 h-10"
            role="img"
            aria-label="Shweta S-Swan signature mark"
          >
            {/* Outer sweeping S-arch flowing down through swan chest and belly into elongated tail */}
            <path
              d="M150 48 C144 24 114 18 93 26 C70 35 64 58 76 74 C90 92 128 100 148 122 C164 140 158 164 134 172 C108 180 78 168 56 154 C42 145 28 148 16 160"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Inner calligraphic weight contour along the upper S curve */}
            <path
              d="M78 46 C71 60 80 74 102 86 C126 99 148 112 155 132"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              opacity="0.85"
            />

            {/* Graceful Swan neck & head nestled inside the upper-right S curve */}
            <path
              d="M153 136 C152 118 142 104 131 92 C119 79 116 62 126 53 C135 45 150 49 152 61 C153 66 155 71 159 75 L151 70"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Delicate serene eye / beak accent */}
            <path
              d="M140 60 C144 63 149 65 153 66"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            />

            {/* Upper wing arch sweeping into the swan's back */}
            <path
              d="M52 128 C72 110 100 112 120 132 C132 144 144 149 156 146"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Elongated flowing tail feather — continuous movement & growth */}
            <path
              d="M128 158 C102 156 84 144 62 138 C38 132 18 140 6 158"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* Mid feather contour */}
            <path
              d="M100 156 C82 146 66 130 50 128"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.85"
            />
            {/* Lower graceful tail ripple */}
            <path
              d="M84 162 C66 154 48 156 36 168"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.85"
            />
          </svg>
        </div>

        {/* Clean "by Shweta" label floating directly below the logo */}
        <span className="pointer-events-none mt-0.5 text-[9px] tracking-[0.2em] uppercase font-medium text-[var(--color-primary)] opacity-0 -translate-y-0.5 group-hover:opacity-90 group-hover:translate-y-0 transition-all duration-300 whitespace-nowrap">
          by Shweta
        </span>
      </div>
    </div>
  );
}
