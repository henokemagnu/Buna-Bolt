import fs from 'node:fs';
import path from 'node:path';

const STORE_PATH = path.resolve('.data/buna-bolt-store.json');

interface StoreResetShape {
  users: Record<string, unknown>;
  profiles: Record<string, unknown>;
  leaderboard: Record<string, unknown>;
  shopOrders: Record<string, unknown>;
  processedChargeIds: Record<string, unknown>;
  phoneToChat: Record<string, unknown>;
  botChats: Record<string, unknown>;
  telegramPhoneVerifications: Record<string, unknown>;
  processedWebhookUpdates: unknown[];
}

function summarizeStore(data: Record<string, unknown> | null): Record<string, number | boolean> {
  const obj = data ?? {};
  const countKeys = (key: string): number => {
    const val = obj[key];
    if (Array.isArray(val)) return val.length;
    if (val && typeof val === 'object') return Object.keys(val).length;
    return 0;
  };
  return {
    telegramPhoneVerifications: countKeys('telegramPhoneVerifications'),
    phoneToChat: countKeys('phoneToChat'),
    botChats: countKeys('botChats'),
    processedWebhookUpdates: countKeys('processedWebhookUpdates'),
    processedChargeIds: countKeys('processedChargeIds'),
    shopOrders: countKeys('shopOrders'),
    leaderboard: countKeys('leaderboard'),
    profiles: countKeys('profiles'),
    users: countKeys('users'),
    hasOtpCodesField: Object.prototype.hasOwnProperty.call(obj, 'otpCodes'),
  };
}

function runReset(): void {
  let beforeRaw: Record<string, unknown> | null = null;
  if (fs.existsSync(STORE_PATH)) {
    try {
      beforeRaw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Record<string, unknown>;
    } catch {
      beforeRaw = null;
    }
  }
  const beforeCounts = summarizeStore(beforeRaw);

  // Clear dependent records in logical foreign-key-safe order before clearing users
  const emptyStore: StoreResetShape = {
    telegramPhoneVerifications: {},
    phoneToChat: {},
    botChats: {},
    processedWebhookUpdates: [],
    processedChargeIds: {},
    shopOrders: {},
    leaderboard: {},
    profiles: {},
    users: {},
  };

  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  const tmpPath = `${STORE_PATH}.reset.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(emptyStore), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);

  const verifiedRaw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Record<string, unknown>;
  const afterCounts = summarizeStore(verifiedRaw);

  const nonZero = Object.entries(afterCounts).filter(([key, val]) =>
    key === 'hasOtpCodesField' ? val !== false : val !== 0,
  );
  if (nonZero.length > 0) {
    throw new Error(`Database reset verification failed: ${JSON.stringify(nonZero)}`);
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        storePath: STORE_PATH,
        before: beforeCounts,
        after: afterCounts,
      },
      null,
      2,
    ),
  );
}

runReset();
