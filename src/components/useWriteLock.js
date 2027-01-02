import { useRef, useState } from 'react';

export function recordId(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? String(value) : '';
  if (typeof value !== 'string') return '';
  const id = value.trim();
  return /^[\w-][\w.-]*$/.test(id) && !/^(null|undefined|nan)$/i.test(id) ? id : '';
}

// The ref also covers a second event before React renders the disabled controls.
export function useWriteLock() {
  const locked = useRef(false);
  const [saving, setSaving] = useState(false);
  function begin() {
    if (locked.current) return false;
    locked.current = true;
    setSaving(true);
    return true;
  }
  function finish() {
    locked.current = false;
    setSaving(false);
  }
  return { saving, locked, begin, finish };
}
