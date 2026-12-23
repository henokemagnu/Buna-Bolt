export const USERS_STORAGE_KEY = 'buna_bolt_users';

export interface BunaBoltUserRecord {
  uid: string;
  telegramId: string;
  displayName: string;
  username: string | null;
  photoUrl: string | null;
  createdAt: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage access blocked (e.g. restricted iframe)
  }
  return null;
}

export function sanitizeAccountDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 40);
}

export function listLocalUserRecords(
  storage: StorageLike | null = getDefaultStorage(),
): Record<string, BunaBoltUserRecord> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(USERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, BunaBoltUserRecord> = {};
    for (const [id, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Partial<BunaBoltUserRecord>;
      const telegramId = typeof rec.telegramId === 'string' && rec.telegramId.trim()
        ? rec.telegramId.trim()
        : id.trim();
      const displayName = typeof rec.displayName === 'string' ? sanitizeAccountDisplayName(rec.displayName) : '';
      if (!telegramId || !displayName) continue;
      clean[telegramId] = {
        uid: typeof rec.uid === 'string' && rec.uid ? rec.uid : `tg_${telegramId}`,
        telegramId,
        displayName,
        username: typeof rec.username === 'string' && rec.username.trim() ? rec.username.trim() : null,
        photoUrl: typeof rec.photoUrl === 'string' && rec.photoUrl.trim() ? rec.photoUrl.trim() : null,
        createdAt: typeof rec.createdAt === 'string' && rec.createdAt ? rec.createdAt : new Date().toISOString(),
      };
    }
    return clean;
  } catch {
    return {};
  }
}

export function getLocalUserByTelegramId(
  telegramId: string,
  storage: StorageLike | null = getDefaultStorage(),
): BunaBoltUserRecord | null {
  const cleanId = String(telegramId).trim();
  if (!cleanId) return null;
  const users = listLocalUserRecords(storage);
  return users[cleanId] ?? null;
}

export function saveLocalUserRecord(
  record: BunaBoltUserRecord,
  storage: StorageLike | null = getDefaultStorage(),
): BunaBoltUserRecord {
  const cleanName = sanitizeAccountDisplayName(record.displayName);
  if (!cleanName) {
    throw new Error('Display name cannot be empty.');
  }
  const cleanId = String(record.telegramId).trim();
  if (!cleanId) {
    throw new Error('Missing Telegram user ID.');
  }
  const normalized: BunaBoltUserRecord = {
    uid: record.uid || `tg_${cleanId}`,
    telegramId: cleanId,
    displayName: cleanName,
    username: record.username ?? null,
    photoUrl: record.photoUrl ?? null,
    createdAt: record.createdAt || new Date().toISOString(),
  };

  if (storage) {
    try {
      const users = listLocalUserRecords(storage);
      users[cleanId] = normalized;
      storage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    } catch {
      // Non-fatal in private browsing / quota exceeded
    }
  }
  return normalized;
}

export function createLocalUserRecord(
  input: {
    telegramId: string;
    displayName: string;
    username: string | null;
    photoUrl: string | null;
  },
  storage: StorageLike | null = getDefaultStorage(),
): BunaBoltUserRecord {
  const existing = getLocalUserByTelegramId(input.telegramId, storage);
  if (existing) {
    return existing;
  }
  return saveLocalUserRecord(
    {
      uid: `tg_${String(input.telegramId).trim()}`,
      telegramId: String(input.telegramId).trim(),
      displayName: input.displayName,
      username: input.username,
      photoUrl: input.photoUrl,
      createdAt: new Date().toISOString(),
    },
    storage,
  );
}

export function deleteLocalUserRecord(
  telegramId: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  const cleanId = String(telegramId).trim();
  if (!cleanId || !storage) return;
  try {
    const users = listLocalUserRecords(storage);
    if (users[cleanId]) {
      delete users[cleanId];
      storage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    }
  } catch {
    // Ignore storage errors
  }
}
