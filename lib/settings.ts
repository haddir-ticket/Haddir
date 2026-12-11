export type ThemeMode = "light" | "dark" | "system";

/**
 * Device settings: the theme and the notification switches belong to this
 * browser. `name` and `phone` are only a cache of the profile in the database
 * (profiles.full_name and profiles.phone); the settings screen reads the real
 * values from /api/profile and writes them back there.
 */
export type HaddirSettings = {
  name: string;
  phone: string;
  theme: ThemeMode;
  generalNotifications: boolean;
  favoriteEventNotifications: boolean;
};

// Default contact link; replace with the official link later.
export const CONTACT_URL = "https://wa.me/249966563743";

const SETTINGS_KEY = "haddir-settings";
const THEME_KEY = "haddir-theme";

export const defaultSettings: HaddirSettings = {
  name: "",
  phone: "",
  theme: "light",
  generalNotifications: false,
  favoriteEventNotifications: false,
};

export function getSettings(): HaddirSettings {
  if (typeof window === "undefined") return defaultSettings;
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    return {
      ...defaultSettings,
      ...stored,
      theme: ["light", "dark", "system"].includes(stored.theme)
        ? stored.theme
        : (["light", "dark", "system"].includes(localStorage.getItem(THEME_KEY) || "")
          ? localStorage.getItem(THEME_KEY) as ThemeMode
          : defaultSettings.theme),
      phone: String(stored.phone || "").replace(/\D/g, "").slice(0, 9),
      generalNotifications: Boolean(stored.generalNotifications),
      favoriteEventNotifications: Boolean(stored.favoriteEventNotifications),
    };
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(update: Partial<HaddirSettings>): HaddirSettings {
  const next = { ...getSettings(), ...update };
  if (typeof window !== "undefined") {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    if (update.theme) localStorage.setItem(THEME_KEY, update.theme);
  }
  return next;
}

export function applyThemeMode(mode: ThemeMode): "light" | "dark" {
  const resolved = mode === "system"
    ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : mode;
  document.documentElement.dataset.theme = resolved;
  return resolved;
}

export function getThemeMode(): ThemeMode {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "dark" || stored === "light" || stored === "system") return stored;
  return getSettings().theme;
}
