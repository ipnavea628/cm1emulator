import type { OSAppId } from '../../types/os';

interface AppIconProps {
  id: OSAppId;
  className?: string;
}

export function AppIcon({ id, className = 'w-8 h-8' }: AppIconProps) {
  switch (id) {
    case 'visitor':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="vis_bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </linearGradient>
            <linearGradient id="vis_cube" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#bae6fd" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill="url(#vis_bg)" />
          <polygon points="24,9 39,17 24,25 9,17" fill="#e0f2fe" />
          <polygon points="9,17 24,25 24,39 9,31" fill="url(#vis_cube)" opacity="0.9" />
          <polygon points="39,17 24,25 24,39 39,31" fill="#38bdf8" opacity="0.95" />
          <path
            d="M14 29c2-4 6-6 10-5 3-4 8-3 10 1"
            fill="none"
            stroke="#0f172a"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="35" cy="14" r="4.5" fill="#fbbf24" stroke="#0f172a" strokeWidth="1.5" />
        </svg>
      );

    case 'explorer':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="exp_back" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
            <linearGradient id="exp_front" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill="#1e293b" />
          <path
            d="M7 14a3 3 0 0 1 3-3h9l3 3h16a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V14z"
            fill="url(#exp_back)"
          />
          <rect x="11" y="16" width="26" height="6" rx="1.5" fill="#fef9c3" opacity="0.9" />
          <path
            d="M7 20a2.5 2.5 0 0 1 2.5-2.5h29A2.5 2.5 0 0 1 41 20v15a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V20z"
            fill="url(#exp_front)"
          />
          <rect x="15" y="25" width="18" height="3.5" rx="1.75" fill="#92400e" opacity="0.45" />
        </svg>
      );

    case 'editor':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="pad_bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill="url(#pad_bg)" stroke="#334155" strokeWidth="1.5" />
          <path d="M12 10h17l7 7v21a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2z" fill="#172554" />
          <path d="M29 10l7 7h-5a2 2 0 0 1-2-2v-5z" fill="#38bdf8" />
          <rect x="14" y="17" width="10" height="2.4" rx="1.2" fill="#22d3ee" />
          <rect x="14" y="22.5" width="17" height="2.4" rx="1.2" fill="#94a3b8" />
          <rect x="14" y="28" width="13" height="2.4" rx="1.2" fill="#34d399" />
          <rect x="14" y="33.5" width="16" height="2.4" rx="1.2" fill="#94a3b8" />
        </svg>
      );

    case 'shell':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ps_bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill="url(#ps_bg)" stroke="#60a5fa" strokeWidth="1.2" />
          <path
            d="M13 16l10 8-10 8"
            fill="none"
            stroke="#f8fafc"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="24" y="30" width="11" height="3.6" rx="1.5" fill="#38bdf8" />
        </svg>
      );

    case 'discord':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cord_bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="55%" stopColor="#4f46e5" />
              <stop offset="100%" stopColor="#312e81" />
            </linearGradient>
            <linearGradient id="cord_bolt" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill="url(#cord_bg)" />
          {/* Rounded chat speech bubble */}
          <path
            d="M11 14a5 5 0 0 1 5-5h16a5 5 0 0 1 5 5v13a5 5 0 0 1-5 5H21l-6.5 5.5c-.7.6-1.8.1-1.8-.8V32H16a5 5 0 0 1-5-5V14z"
            fill="#0f172a"
            fillOpacity="0.35"
            transform="translate(0 1)"
          />
          <path
            d="M11 14a5 5 0 0 1 5-5h16a5 5 0 0 1 5 5v13a5 5 0 0 1-5 5H21l-6.5 5.5c-.7.6-1.8.1-1.8-.8V32H16a5 5 0 0 1-5-5V14z"
            fill="#f8fafc"
          />
          {/* Storm anvil cloud inside bubble */}
          <path
            d="M17.5 23.5h13a3.5 3.5 0 0 0 .4-6.98 5.2 5.2 0 0 0-9.95-1.35A3.8 3.8 0 0 0 17.5 23.5z"
            fill="#38bdf8"
          />
          {/* Crisp lightning bolt */}
          <polygon
            points="25.5,20 21.2,26 24.4,26 22.8,31.2 28.2,24.4 24.8,24.4"
            fill="url(#cord_bolt)"
          />
        </svg>
      );

    case 'sharpvue':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sv_bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#064e3b" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill="url(#sv_bg)" stroke="#10b981" strokeWidth="1.2" />
          <line x1="10" y1="36" x2="38" y2="12" stroke="#334155" strokeWidth="1.5" />
          <line x1="10" y1="26" x2="26" y2="12" stroke="#334155" strokeWidth="1.5" />
          <line x1="22" y1="36" x2="38" y2="22" stroke="#334155" strokeWidth="1.5" />
          <path
            d="M15 36L21 26L25 19L33 12"
            fill="none"
            stroke="#f43f5e"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12 36L17 28L19 22L26 14"
            fill="none"
            stroke="#34d399"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'browser':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sky_ring1" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
            <linearGradient id="sky_core" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill="#0f172a" stroke="#334155" strokeWidth="1.2" />
          {/* Multi-arc browser compass ring */}
          <path d="M24 9a15 15 0 0 1 13.4 8.2H24z" fill="url(#sky_ring1)" />
          <path d="M37.4 17.2A15 15 0 0 1 24 39l6.5-11.2z" fill="#22c55e" />
          <path d="M24 39A15 15 0 0 1 11.2 16.5L17.5 27.6z" fill="#eab308" />
          <path d="M11.2 16.5A15 15 0 0 1 24 9v8.2z" fill="#ef4444" />
          <circle cx="24" cy="24" r="8.2" fill="#f8fafc" />
          <circle cx="24" cy="24" r="6" fill="url(#sky_core)" />
        </svg>
      );

    case 'sysmon':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sys_bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill="url(#sys_bg)" stroke="#38bdf8" strokeWidth="1.2" />
          <rect x="9" y="10" width="30" height="28" rx="3" fill="#0b1322" stroke="#334155" strokeWidth="1.4" />
          <path d="M11 27 L17 27 L20 17 L24 31 L28 21 L31 25 L37 25" fill="none" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11 32 L21 32 L25 29 L31 32 L37 32" fill="none" stroke="#f59e0b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'notes':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="note_bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="11" fill="#1e293b" />
          <rect x="10" y="9" width="28" height="30" rx="3" fill="#fef3c7" />
          <rect x="10" y="9" width="28" height="8" rx="3" fill="url(#note_bg)" />
          <line x1="15" y1="22" x2="33" y2="22" stroke="#92400e" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
          <line x1="15" y1="27.5" x2="31" y2="27.5" stroke="#92400e" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
          <line x1="15" y1="33" x2="26" y2="33" stroke="#92400e" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}
