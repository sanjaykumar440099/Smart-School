import { effect, signal } from "@angular/core";

// Store display preferences only. Authorization data always comes from the server.
export function preference<T>(key: string, initial: T, valid: (value: unknown) => value is T) {
  let value = initial;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (valid(saved)) value = saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  const state = signal(value);
  effect(() => {
    const current = state();
    try { localStorage.setItem(key, JSON.stringify(current)); }
    catch { /* Keep the in-memory preference. */ }
  });
  return state;
}
