// Light or dark appearance. It follows the system unless the user picks one;
// the choice is remembered in this browser profile only.

export type Theme = "system" | "light" | "dark";
export const THEMES: Theme[] = ["system", "light", "dark"];

const STORAGE_KEY = "erasecord.theme";

function savedTheme(): Theme {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

const state = $state<{ choice: Theme }>({ choice: savedTheme() });

/** app.css keys its colours on this attribute; without it the system decides. */
export function applyTheme() {
  if (typeof document === "undefined") return;
  if (state.choice === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", state.choice);
}

export const theme = {
  get choice(): Theme {
    return state.choice;
  },
  set(choice: Theme) {
    state.choice = choice;
    try {
      if (choice === "system") localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, choice);
    } catch {
      // Not remembered, but still used for this session.
    }
    applyTheme();
  },
};
