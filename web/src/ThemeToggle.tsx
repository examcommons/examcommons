import { setTheme, THEME_CHOICES, useTheme, type ThemeChoice } from "./theme";

const LABEL: Record<ThemeChoice, string> = { system: "Match system", light: "Light", dark: "Dark" };

function Icon({ choice }: { choice: ThemeChoice }) {
  const common = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;
  if (choice === "light") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  }
  if (choice === "dark") {
    return (
      <svg {...common}>
        <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

/**
 * Three buttons, one pressed: follow the system, light or dark. Icons keep it small enough for a phone header;
 * each button's name comes from hidden text, and a tooltip shows it to mouse users.
 */
export default function ThemeToggle() {
  const theme = useTheme();
  return (
    <div className="theme-pick" role="group" aria-label="Color theme">
      {THEME_CHOICES.map((c) => (
        <button key={c} type="button" aria-pressed={theme === c} title={LABEL[c]} onClick={() => setTheme(c)}>
          <Icon choice={c} />
          <span className="sr-only">{LABEL[c]}</span>
        </button>
      ))}
    </div>
  );
}
