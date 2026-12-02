import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

const storageKey = "pa-sparet-theme";

export function ThemeToggle() {
  const [dark, setDark] = useState(true);

  useEffect(() => {
    try {
      const savedDark = localStorage.getItem(storageKey) !== "light";
      document.documentElement.classList.toggle("dark", savedDark);
      setDark(savedDark);
    } catch {
      document.documentElement.classList.add("dark");
      // Theme switching still works when browser storage is unavailable.
    }
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey) return;
      const savedDark = event.newValue !== "light";
      document.documentElement.classList.toggle("dark", savedDark);
      setDark(savedDark);
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const label = dark ? "Byt till ljust läge" : "Byt till mörkt läge";

  return (
    <Button
      variant="secondary"
      size="icon"
      className="theme-toggle fixed left-3 z-50 size-10 rounded-full border border-border bg-card text-card-foreground hover:bg-secondary"
      aria-label={label}
      title={label}
      aria-pressed={dark}
      onClick={() => {
        const next = !dark;
        document.documentElement.classList.toggle("dark", next);
        setDark(next);
        try {
          localStorage.setItem(storageKey, next ? "dark" : "light");
        } catch {
          // Keep the selected theme for this page even without storage.
        }
      }}
    >
      {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  );
}