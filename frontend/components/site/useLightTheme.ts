"use client";
import { useEffect } from "react";

/** Institute pages are always light, whatever theme the dashboard uses.
 *  Pass false (editor preview) to leave the dashboard's theme alone. */
export function useLightTheme(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    const wasDark = root.classList.contains("dark");
    root.classList.remove("dark");
    return () => { if (wasDark) root.classList.add("dark"); };
  }, [enabled]);
}
