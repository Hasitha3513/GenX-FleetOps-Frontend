const KEY = 'vms_user_preferences';
const START_PAGES = ['/', '/companies', '/employees', '/vehicles'];

function preferenceKey(auth) {
  const company = auth?.companyId ?? auth?.companyCode;
  const user = auth?.userId ?? auth?.username;
  if (user == null || !String(user).trim()) return null;
  return KEY + ':' + JSON.stringify([company ?? null, auth.userId != null ? 'id' : 'username', user]);
}

export function readPreferences(auth) {
  try {
    const key = preferenceKey(auth);
    const raw = key && localStorage.getItem(key);
    // Old records have no owner. Only carry over the non-personal landing page.
    const parsed = JSON.parse(raw || localStorage.getItem(KEY) || '{}');
    const startPage = START_PAGES.includes(parsed?.startPage) ? parsed.startPage : '/';
    return raw ? { ...parsed, startPage } : { startPage };
  } catch {
    return { startPage: '/' };
  }
}

export function savePreferences(auth, preferences) {
  const key = preferenceKey(auth);
  if (!key) throw new Error('Cannot identify this account.');
  localStorage.setItem(key, JSON.stringify(preferences));
}
