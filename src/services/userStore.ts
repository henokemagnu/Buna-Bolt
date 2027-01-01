import {
  getNameChangeCooldownStatus,
  resolveInGameAvatar,
  sanitizeAvatarUpdatedAt,
  sanitizeLastNameChangedAt,
  validateOnboardingAge,
  validateOnboardingCountry,
  validateOnboardingGender,
  validateStrictAuthUsername,
  type CeremonyAvatarId,
  type OnboardingGender,
  type ProfileImageMode,
} from './profileHelpers.ts';
import { normalizePhoneToE164, PHONE_AUTH_ERRORS, sanitizeE164Phone } from './phoneFormat.ts';

export const USERS_STORAGE_KEY = 'buna_bolt_users';
export const SESSION_STORAGE_KEY = 'buna_bolt_session';

export interface BunaBoltUserRecord {
  uid: string;
  telegramId: string;
  displayName: string;
  name?: string;
  username: string | null;
  hasPassword?: boolean;
  profileImageMode?: ProfileImageMode;
  avatarId?: CeremonyAvatarId | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl: string | null;
  phoneNumber?: string;
  age?: number;
  gender?: OnboardingGender;
  country?: string;
  language?: string;
  lastNameChangedAt?: string;
  authMethod?: 'telegram';
  createdAt: string;
  hasCompletedRun?: boolean;
  runsCount?: number;
  bestScore?: number;
  leaderboardEligible?: boolean;
}

export interface BunaBoltSessionRecord {
  uid: string;
  authMethod: 'telegram';
  displayName: string;
  name: string;
  username?: string | null;
  hasPassword?: boolean;
  telegramId: string;
  profileImageMode?: ProfileImageMode;
  avatarId?: CeremonyAvatarId | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl: string | null;
  phoneNumber?: string;
  country?: string;
  language?: string;
  age?: number;
  gender?: OnboardingGender;
  lastNameChangedAt?: string;
  createdAt: string;
  signedInAt: string;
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
      const telegramId =
        typeof rec.telegramId === 'string' && rec.telegramId.trim()
          ? rec.telegramId.trim()
          : id.trim();
      const rawName =
        typeof rec.name === 'string' && rec.name.trim()
          ? rec.name
          : typeof rec.displayName === 'string'
            ? rec.displayName
            : '';
      const displayName = sanitizeAccountDisplayName(rawName);
      if (!telegramId || !displayName) continue;

      const validAge = rec.age !== undefined ? validateOnboardingAge(rec.age) : null;
      const validGender = validateOnboardingGender(rec.gender) ?? undefined;
      const validCountry = validateOnboardingCountry(rec.country) ?? undefined;
      const validPhone = sanitizeE164Phone(rec.phoneNumber) ?? undefined;
      const validLastNameChangedAt = sanitizeLastNameChangedAt(rec.lastNameChangedAt);

      const resolvedAvatar = resolveInGameAvatar({
        profileImageMode: rec.profileImageMode,
        avatarId: rec.avatarId,
        customAvatarUrl: rec.customAvatarUrl,
        photoUrl: rec.photoUrl,
      });
      const validAvatarUpdatedAt = sanitizeAvatarUpdatedAt(rec.avatarUpdatedAt);
      clean[telegramId] = {
        uid: typeof rec.uid === 'string' && rec.uid ? rec.uid : `tg_${telegramId}`,
        telegramId,
        displayName,
        name: displayName,
        ...(validPhone ? { phoneNumber: validPhone } : {}),
        ...(validAge && validAge.valid ? { age: validAge.age } : {}),
        ...(validGender ? { gender: validGender } : {}),
        ...(validCountry ? { country: validCountry } : {}),
        ...(typeof rec.language === 'string' && rec.language ? { language: rec.language } : {}),
        ...(typeof rec.hasPassword === 'boolean' ? { hasPassword: rec.hasPassword } : {}),
        ...(validLastNameChangedAt ? { lastNameChangedAt: validLastNameChangedAt } : {}),
        authMethod: 'telegram',
        username: typeof rec.username === 'string' && rec.username.trim() ? rec.username.trim() : null,
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        ...(validAvatarUpdatedAt ? { avatarUpdatedAt: validAvatarUpdatedAt } : {}),
        photoUrl: resolvedAvatar.displayUrl,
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

export function getLocalUserByPhoneNumber(
  phoneNumber: string,
  storage: StorageLike | null = getDefaultStorage(),
): BunaBoltUserRecord | null {
  const normalized = sanitizeE164Phone(phoneNumber);
  if (!normalized) return null;
  const users = listLocalUserRecords(storage);
  for (const record of Object.values(users)) {
    if (record.phoneNumber && sanitizeE164Phone(record.phoneNumber) === normalized) {
      return record;
    }
  }
  return null;
}

export function saveLocalUserRecord(
  record: BunaBoltUserRecord,
  storage: StorageLike | null = getDefaultStorage(),
): BunaBoltUserRecord {
  const cleanName = sanitizeAccountDisplayName(record.name || record.displayName);
  if (!cleanName) {
    throw new Error('Display name cannot be empty.');
  }
  const cleanTelegramId = String(record.telegramId ?? '').trim();
  if (!cleanTelegramId) {
    throw new Error('Missing Telegram user ID.');
  }
  const validPhone = sanitizeE164Phone(record.phoneNumber) ?? undefined;
  const validLastNameChangedAt = sanitizeLastNameChangedAt(record.lastNameChangedAt);

  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: record.profileImageMode,
    avatarId: record.avatarId,
    customAvatarUrl: record.customAvatarUrl,
    photoUrl: record.photoUrl,
  });
  const validAvatarUpdatedAt = sanitizeAvatarUpdatedAt(record.avatarUpdatedAt);
  const normalized: BunaBoltUserRecord = {
    uid: record.uid || `tg_${cleanTelegramId}`,
    telegramId: cleanTelegramId,
    displayName: cleanName,
    name: cleanName,
    ...(validPhone ? { phoneNumber: validPhone } : {}),
    ...(record.age !== undefined ? { age: record.age } : {}),
    ...(record.gender ? { gender: record.gender } : {}),
    ...(record.country ? { country: record.country } : {}),
    ...(typeof record.language === 'string' && record.language ? { language: record.language } : {}),
    ...(typeof record.hasPassword === 'boolean' ? { hasPassword: record.hasPassword } : {}),
    ...(validLastNameChangedAt ? { lastNameChangedAt: validLastNameChangedAt } : {}),
    authMethod: 'telegram',
    username: record.username ?? null,
    profileImageMode: resolvedAvatar.profileImageMode,
    avatarId: resolvedAvatar.avatarId,
    customAvatarUrl: resolvedAvatar.customAvatarUrl,
    ...(validAvatarUpdatedAt ? { avatarUpdatedAt: validAvatarUpdatedAt } : {}),
    photoUrl: resolvedAvatar.displayUrl,
    createdAt: record.createdAt || new Date().toISOString(),
  };

  if (storage) {
    try {
      const users = listLocalUserRecords(storage);
      users[cleanTelegramId] = normalized;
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
    phoneNumber?: string;
    age?: number;
    gender?: OnboardingGender;
    country?: string;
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
      name: input.displayName,
      username: input.username,
      photoUrl: input.photoUrl,
      ...(input.phoneNumber ? { phoneNumber: input.phoneNumber } : {}),
      ...(input.age !== undefined ? { age: input.age } : {}),
      ...(input.gender ? { gender: input.gender } : {}),
      ...(input.country ? { country: input.country } : {}),
      authMethod: 'telegram',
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

export function getLocalSession(
  storage: StorageLike | null = getDefaultStorage(),
): BunaBoltSessionRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BunaBoltSessionRecord> | null;
    if (!parsed || typeof parsed !== 'object') return null;

    const telegramId = typeof parsed.telegramId === 'string' ? parsed.telegramId.trim() : '';
    const uid = typeof parsed.uid === 'string' && parsed.uid.trim()
      ? parsed.uid.trim()
      : telegramId
        ? `tg_${telegramId}`
        : '';
    const name = typeof parsed.name === 'string'
      ? sanitizeAccountDisplayName(parsed.name)
      : typeof parsed.displayName === 'string'
        ? sanitizeAccountDisplayName(parsed.displayName)
        : '';
    if (!uid || !name || !telegramId) return null;

    const validGender = validateOnboardingGender(parsed.gender) ?? undefined;
    const validCountry = validateOnboardingCountry(parsed.country) ?? undefined;
    const validPhone = sanitizeE164Phone(parsed.phoneNumber) ?? undefined;
    const validLastNameChangedAt = sanitizeLastNameChangedAt(parsed.lastNameChangedAt);

    const resolvedAvatar = resolveInGameAvatar({
      profileImageMode: parsed.profileImageMode,
      avatarId: parsed.avatarId,
      customAvatarUrl: parsed.customAvatarUrl,
      photoUrl: parsed.photoUrl,
    });
    const validAvatarUpdatedAt = sanitizeAvatarUpdatedAt(parsed.avatarUpdatedAt);
    return {
      uid,
      authMethod: 'telegram',
      displayName: name,
      name,
      ...(parsed.username !== undefined ? { username: parsed.username } : {}),
      ...(typeof parsed.hasPassword === 'boolean' ? { hasPassword: parsed.hasPassword } : {}),
      telegramId,
      profileImageMode: resolvedAvatar.profileImageMode,
      avatarId: resolvedAvatar.avatarId,
      customAvatarUrl: resolvedAvatar.customAvatarUrl,
      ...(validAvatarUpdatedAt ? { avatarUpdatedAt: validAvatarUpdatedAt } : {}),
      photoUrl: resolvedAvatar.displayUrl,
      ...(validPhone ? { phoneNumber: validPhone } : {}),
      ...(validCountry ? { country: validCountry } : {}),
      ...(typeof parsed.language === 'string' && parsed.language ? { language: parsed.language } : {}),
      ...(typeof parsed.age === 'number' ? { age: parsed.age } : {}),
      ...(validGender ? { gender: validGender } : {}),
      ...(validLastNameChangedAt ? { lastNameChangedAt: validLastNameChangedAt } : {}),
      createdAt: typeof parsed.createdAt === 'string' && parsed.createdAt ? parsed.createdAt : new Date().toISOString(),
      signedInAt: typeof parsed.signedInAt === 'string' && parsed.signedInAt ? parsed.signedInAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveLocalSession(
  session: BunaBoltSessionRecord,
  storage: StorageLike | null = getDefaultStorage(),
): BunaBoltSessionRecord {
  const cleanName = sanitizeAccountDisplayName(session.name || session.displayName);
  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: session.profileImageMode,
    avatarId: session.avatarId,
    customAvatarUrl: session.customAvatarUrl,
    photoUrl: session.photoUrl,
  });
  const validAvatarUpdatedAt = sanitizeAvatarUpdatedAt(session.avatarUpdatedAt);
  const normalized: BunaBoltSessionRecord = {
    ...session,
    authMethod: 'telegram',
    displayName: cleanName || 'Runner',
    name: cleanName || 'Runner',
    profileImageMode: resolvedAvatar.profileImageMode,
    avatarId: resolvedAvatar.avatarId,
    customAvatarUrl: resolvedAvatar.customAvatarUrl,
    ...(validAvatarUpdatedAt ? { avatarUpdatedAt: validAvatarUpdatedAt } : {}),
    photoUrl: resolvedAvatar.displayUrl,
    signedInAt: session.signedInAt || new Date().toISOString(),
    createdAt: session.createdAt || new Date().toISOString(),
  };
  if (storage) {
    try {
      storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage errors
    }
  }
  return normalized;
}

export function clearLocalSession(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem?.(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function saveSessionFromUserRecord(
  record: BunaBoltUserRecord,
  storage: StorageLike | null = getDefaultStorage(),
): BunaBoltSessionRecord {
  const validPhone = sanitizeE164Phone(record.phoneNumber) ?? undefined;
  const validLastNameChangedAt = sanitizeLastNameChangedAt(record.lastNameChangedAt);
  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: record.profileImageMode,
    avatarId: record.avatarId,
    customAvatarUrl: record.customAvatarUrl,
    photoUrl: record.photoUrl,
  });
  const validAvatarUpdatedAt = sanitizeAvatarUpdatedAt(record.avatarUpdatedAt);
  return saveLocalSession(
    {
      uid: record.uid,
      authMethod: 'telegram',
      displayName: record.displayName,
      name: record.name || record.displayName,
      username: record.username ?? null,
      ...(typeof record.hasPassword === 'boolean' ? { hasPassword: record.hasPassword } : {}),
      telegramId: record.telegramId,
      profileImageMode: resolvedAvatar.profileImageMode,
      avatarId: resolvedAvatar.avatarId,
      customAvatarUrl: resolvedAvatar.customAvatarUrl,
      ...(validAvatarUpdatedAt ? { avatarUpdatedAt: validAvatarUpdatedAt } : {}),
      photoUrl: resolvedAvatar.displayUrl,
      ...(validPhone ? { phoneNumber: validPhone } : {}),
      ...(record.country ? { country: record.country } : {}),
      ...(record.language ? { language: record.language } : {}),
      ...(record.age !== undefined ? { age: record.age } : {}),
      ...(record.gender ? { gender: record.gender } : {}),
      ...(validLastNameChangedAt ? { lastNameChangedAt: validLastNameChangedAt } : {}),
      createdAt: record.createdAt,
      signedInAt: new Date().toISOString(),
    },
    storage,
  );
}

/**
 * Tap to Continue gate: strictly checks whether buna_bolt_session exists
 * so signed-out players always see the Sign-In / Sign-Up modal.
 */
export function hasActiveOnboardingSession(localSession: BunaBoltSessionRecord | null): boolean {
  return Boolean(localSession && localSession.telegramId && localSession.uid);
}

export function updateLocalUserProfileAndSession(
  input: {
    telegramId: string;
    uid?: string;
    username?: string | null;
    phoneNumber?: string | null;
    hasPassword?: boolean;
    name: string;
    profileImageMode?: ProfileImageMode;
    avatarId?: string | null;
    customAvatarUrl?: string | null;
    avatarUpdatedAt?: number;
    photoUrl: string | null;
    age: number;
    gender: OnboardingGender;
    country: string;
    language?: string;
  },
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now(),
): { account: BunaBoltUserRecord; session: BunaBoltSessionRecord } {
  const cleanName = sanitizeAccountDisplayName(input.name);
  if (!cleanName) {
    throw new Error('Please enter your name.');
  }
  const ageCheck = validateOnboardingAge(input.age);
  if (!ageCheck.valid) {
    throw new Error(ageCheck.error);
  }
  const validGender = validateOnboardingGender(input.gender);
  if (!validGender) {
    throw new Error('Please select a valid gender.');
  }
  const validCountry = validateOnboardingCountry(input.country);
  if (!validCountry) {
    throw new Error('Please select a valid country.');
  }

  const cleanTelegramId = String(input.telegramId ?? '').trim();
  if (!cleanTelegramId) {
    throw new Error('Missing Telegram user ID.');
  }

  const existingRecord = getLocalUserByTelegramId(cleanTelegramId, storage);
  const currentSession = getLocalSession(storage);
  const nowIso = new Date(nowMs).toISOString();

  const previousName = sanitizeAccountDisplayName(
    existingRecord?.name ||
      existingRecord?.displayName ||
      currentSession?.name ||
      currentSession?.displayName ||
      '',
  );
  const previousLastNameChangedAt =
    sanitizeLastNameChangedAt(existingRecord?.lastNameChangedAt) ??
    sanitizeLastNameChangedAt(currentSession?.lastNameChangedAt);
  const nameChanged = previousName.length > 0 && cleanName !== previousName;

  if (nameChanged) {
    const cooldown = getNameChangeCooldownStatus(previousLastNameChangedAt, nowMs);
    if (cooldown.locked && cooldown.message) {
      throw new Error(cooldown.message);
    }
  }

  const nextLastNameChangedAt = nameChanged ? nowIso : previousLastNameChangedAt;
  const resolvedHasPassword =
    typeof input.hasPassword === 'boolean'
      ? input.hasPassword
      : existingRecord?.hasPassword ?? currentSession?.hasPassword;
  const resolvedLanguage =
    typeof input.language === 'string' && input.language
      ? input.language
      : existingRecord?.language ?? currentSession?.language;

  let resolvedUsername: string | null = existingRecord?.username ?? currentSession?.username ?? null;
  if (input.username !== undefined) {
    const usernameCheck = validateStrictAuthUsername(input.username);
    if (!usernameCheck.valid) {
      throw new Error(usernameCheck.error);
    }
    if (resolvedUsername && usernameCheck.username !== resolvedUsername) {
      throw new Error('Your registered username is permanently locked after Sign-Up.');
    }
    resolvedUsername = usernameCheck.username;
  }

  let resolvedPhoneNumber: string | undefined =
    existingRecord?.phoneNumber ?? currentSession?.phoneNumber;
  if (input.phoneNumber !== undefined) {
    const rawPhone = typeof input.phoneNumber === 'string' ? input.phoneNumber.trim() : '';
    if (!rawPhone) {
      throw new Error(PHONE_AUTH_ERRORS.REQUIRED);
    }
    const cleanPhone = sanitizeE164Phone(rawPhone) ?? normalizePhoneToE164(rawPhone);
    if (!cleanPhone) {
      throw new Error(PHONE_AUTH_ERRORS.INVALID_FORMAT);
    }
    if (resolvedPhoneNumber && cleanPhone !== sanitizeE164Phone(resolvedPhoneNumber)) {
      throw new Error('Your registered phone number is permanently locked after Sign-Up.');
    }
    const phoneOwner = getLocalUserByPhoneNumber(cleanPhone, storage);
    if (phoneOwner && phoneOwner.telegramId !== cleanTelegramId) {
      throw new Error(PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT);
    }
    resolvedPhoneNumber = cleanPhone;
  }

  const hasAvatarPatch =
    input.profileImageMode !== undefined ||
    input.avatarId !== undefined ||
    input.customAvatarUrl !== undefined ||
    input.photoUrl !== undefined;
  const resolvedAvatar = hasAvatarPatch
    ? resolveInGameAvatar({
        profileImageMode: input.profileImageMode,
        avatarId: input.avatarId,
        customAvatarUrl: input.customAvatarUrl,
        photoUrl: input.photoUrl,
      })
    : resolveInGameAvatar({
        profileImageMode: existingRecord?.profileImageMode ?? currentSession?.profileImageMode,
        avatarId: existingRecord?.avatarId ?? currentSession?.avatarId,
        customAvatarUrl: existingRecord?.customAvatarUrl ?? currentSession?.customAvatarUrl,
        photoUrl: existingRecord?.photoUrl ?? currentSession?.photoUrl,
      });
  const nextAvatarUpdatedAt =
    sanitizeAvatarUpdatedAt(input.avatarUpdatedAt) ??
    (hasAvatarPatch ? nowMs : existingRecord?.avatarUpdatedAt ?? currentSession?.avatarUpdatedAt);

  const updatedAccount = saveLocalUserRecord(
    {
      uid: existingRecord?.uid || currentSession?.uid || input.uid || `tg_${cleanTelegramId}`,
      telegramId: cleanTelegramId,
      displayName: cleanName,
      name: cleanName,
      username: resolvedUsername,
      ...(typeof resolvedHasPassword === 'boolean' ? { hasPassword: resolvedHasPassword } : {}),
      profileImageMode: resolvedAvatar.profileImageMode,
      avatarId: resolvedAvatar.avatarId,
      customAvatarUrl: resolvedAvatar.customAvatarUrl,
      ...(nextAvatarUpdatedAt ? { avatarUpdatedAt: nextAvatarUpdatedAt } : {}),
      photoUrl: resolvedAvatar.displayUrl,
      ...(resolvedPhoneNumber ? { phoneNumber: resolvedPhoneNumber } : {}),
      age: ageCheck.age,
      gender: validGender,
      country: validCountry,
      ...(resolvedLanguage ? { language: resolvedLanguage } : {}),
      ...(nextLastNameChangedAt ? { lastNameChangedAt: nextLastNameChangedAt } : {}),
      authMethod: 'telegram',
      createdAt: existingRecord?.createdAt || currentSession?.createdAt || nowIso,
    },
    storage,
  );

  const updatedSession = saveLocalSession(
    {
      uid: updatedAccount.uid,
      authMethod: 'telegram',
      displayName: updatedAccount.displayName,
      name: updatedAccount.displayName,
      username: updatedAccount.username,
      ...(typeof updatedAccount.hasPassword === 'boolean'
        ? { hasPassword: updatedAccount.hasPassword }
        : {}),
      telegramId: updatedAccount.telegramId,
      profileImageMode: updatedAccount.profileImageMode,
      avatarId: updatedAccount.avatarId ?? null,
      customAvatarUrl: updatedAccount.customAvatarUrl ?? null,
      ...(updatedAccount.avatarUpdatedAt ? { avatarUpdatedAt: updatedAccount.avatarUpdatedAt } : {}),
      photoUrl: updatedAccount.photoUrl,
      ...(updatedAccount.phoneNumber ? { phoneNumber: updatedAccount.phoneNumber } : {}),
      country: updatedAccount.country,
      ...(updatedAccount.language ? { language: updatedAccount.language } : {}),
      age: updatedAccount.age,
      gender: updatedAccount.gender,
      ...(updatedAccount.lastNameChangedAt
        ? { lastNameChangedAt: updatedAccount.lastNameChangedAt }
        : {}),
      createdAt: updatedAccount.createdAt,
      signedInAt: currentSession?.signedInAt || nowIso,
    },
    storage,
  );

  return { account: updatedAccount, session: updatedSession };
}

export function updateLocalUserAvatarAndSession(
  input: {
    telegramId: string;
    uid?: string;
    displayNameFallback?: string;
    profileImageMode?: ProfileImageMode;
    avatarId?: string | null;
    customAvatarUrl?: string | null;
    avatarUpdatedAt?: number;
    photoUrl?: string | null;
  },
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now(),
): { account: BunaBoltUserRecord | null; session: BunaBoltSessionRecord } {
  const cleanTelegramId = String(input.telegramId ?? '').trim().replace(/^tg_/, '');
  if (!cleanTelegramId) {
    throw new Error('Missing Telegram user ID.');
  }

  const existingRecord = getLocalUserByTelegramId(cleanTelegramId, storage);
  const currentSession = getLocalSession(storage);
  const nowIso = new Date(nowMs).toISOString();

  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: input.profileImageMode,
    avatarId: input.avatarId,
    customAvatarUrl: input.customAvatarUrl,
    photoUrl: input.photoUrl,
  });
  const nextAvatarUpdatedAt = sanitizeAvatarUpdatedAt(input.avatarUpdatedAt) ?? nowMs;

  let updatedAccount: BunaBoltUserRecord | null = null;
  if (existingRecord) {
    updatedAccount = saveLocalUserRecord(
      {
        ...existingRecord,
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        avatarUpdatedAt: nextAvatarUpdatedAt,
        photoUrl: resolvedAvatar.displayUrl,
      },
      storage,
    );
  }

  const fallbackName =
    sanitizeAccountDisplayName(
      updatedAccount?.displayName ||
        currentSession?.name ||
        currentSession?.displayName ||
        input.displayNameFallback ||
        'Runner',
    ) || 'Runner';

  const updatedSession = saveLocalSession(
    {
      ...(currentSession ?? {}),
      uid: updatedAccount?.uid || currentSession?.uid || input.uid || `tg_${cleanTelegramId}`,
      authMethod: 'telegram',
      displayName: fallbackName,
      name: fallbackName,
      username: updatedAccount?.username ?? currentSession?.username ?? null,
      ...(typeof (updatedAccount?.hasPassword ?? currentSession?.hasPassword) === 'boolean'
        ? { hasPassword: updatedAccount?.hasPassword ?? currentSession?.hasPassword }
        : {}),
      telegramId: cleanTelegramId,
      profileImageMode: resolvedAvatar.profileImageMode,
      avatarId: resolvedAvatar.avatarId ?? null,
      customAvatarUrl: resolvedAvatar.customAvatarUrl ?? null,
      avatarUpdatedAt: nextAvatarUpdatedAt,
      photoUrl: resolvedAvatar.displayUrl,
      ...(updatedAccount?.phoneNumber || currentSession?.phoneNumber
        ? { phoneNumber: updatedAccount?.phoneNumber ?? currentSession?.phoneNumber }
        : {}),
      ...(updatedAccount?.country || currentSession?.country
        ? { country: updatedAccount?.country ?? currentSession?.country }
        : {}),
      ...(updatedAccount?.language || currentSession?.language
        ? { language: updatedAccount?.language ?? currentSession?.language }
        : {}),
      ...(typeof (updatedAccount?.age ?? currentSession?.age) === 'number'
        ? { age: updatedAccount?.age ?? currentSession?.age }
        : {}),
      ...(updatedAccount?.gender || currentSession?.gender
        ? { gender: updatedAccount?.gender ?? currentSession?.gender }
        : {}),
      ...(updatedAccount?.lastNameChangedAt || currentSession?.lastNameChangedAt
        ? { lastNameChangedAt: updatedAccount?.lastNameChangedAt ?? currentSession?.lastNameChangedAt }
        : {}),
      createdAt: updatedAccount?.createdAt || currentSession?.createdAt || nowIso,
      signedInAt: currentSession?.signedInAt || nowIso,
    },
    storage,
  );

  return { account: updatedAccount, session: updatedSession };
}

export function permanentlyDeleteLocalAccount(
  target: { telegramId?: string | null; uid?: string | null },
  storage: StorageLike | null = getDefaultStorage(),
): void {
  const cleanTgId = String(target.telegramId ?? '').trim();
  const cleanUid = String(target.uid ?? '').trim() || (cleanTgId ? `tg_${cleanTgId}` : '');

  if (storage) {
    try {
      const users = listLocalUserRecords(storage);
      let mutated = false;

      if (cleanTgId && users[cleanTgId]) {
        delete users[cleanTgId];
        mutated = true;
      }

      for (const [key, entry] of Object.entries(users)) {
        if (
          (cleanTgId && (key === cleanTgId || entry.telegramId === cleanTgId)) ||
          (cleanUid && entry.uid === cleanUid)
        ) {
          delete users[key];
          mutated = true;
        }
      }

      if (mutated) {
        storage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
      }
    } catch {
      // Ignore storage errors
    }
  }

  clearLocalSession(storage);
}
