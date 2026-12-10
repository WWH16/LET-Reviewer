/**
 * Form drafts kept on this device, so a refresh, a closed tab or a wrong tap never loses what she typed. A draft
 * lives under `draft:<key>` in localStorage until the form is saved or cancelled.
 */
const name = (key: string) => `draft:${key}`;

export function readDraft<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(name(key));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeDraft(key: string, value: unknown) {
  try {
    localStorage.setItem(name(key), JSON.stringify(value));
  } catch {
    // Storage full or blocked: the form still works, only the safety net is gone.
  }
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(name(key));
  } catch {
    // Nothing stored, nothing to clear.
  }
}
