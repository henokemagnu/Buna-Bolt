import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, Loader2, Star, X } from 'lucide-react';
import { audioManager } from '../game/audio';
import {
  isValidTelegramInvoiceUrl,
  REKEBOT_SHOP_PACKAGES,
  SINI_SHOP_PACKAGES,
  type ShopCurrencyKind,
  type ShopPackage,
} from '../game/shop';
import type { PlayerProfile } from '../game/types';
import {
  createStarsInvoice,
  fetchShopOrderStatus,
  fetchShopStatus,
  tryOpenTelegramNativeInvoice,
  type ShopStatusResponse,
} from '../services/shop';
import { RekebotSvgIcon, SiniSvgIcon, TelegramSvgIcon } from './BunaIcons';
import { useLanguage } from './LanguageContext';

interface ShopModalProps {
  profile: PlayerProfile;
  initialTab?: ShopCurrencyKind;
  isSignedIn: boolean;
  onSignIn: () => void;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onClose: () => void;
}

export function ShopModal({
  profile,
  initialTab = 'sini',
  isSignedIn,
  onSignIn,
  onProfileUpdated,
  onClose,
}: ShopModalProps) {
  const { t, languageMeta } = useLanguage();
  const [activeTab, setActiveTab] = useState<ShopCurrencyKind>(initialTab);
  const [shopStatus, setShopStatus] = useState<ShopStatusResponse | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [busyPackageId, setBusyPackageId] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<{
    orderId: string;
    invoiceUrl: string;
    pkg: ShopPackage;
    status: 'pending' | 'cancelled' | 'failed' | 'paid';
    profileSynced?: boolean;
  } | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'error' | 'setup' | 'success';
    message: string;
    webhookUrl?: string;
    authRequired?: boolean;
  } | null>(null);

  const pollTimerRef = useRef<number | null>(null);
  const invoiceCleanupRef = useRef<(() => void) | null>(null);
  const rewardedOrdersRef = useRef<Set<string>>(new Set());
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const onProfileUpdatedRef = useRef(onProfileUpdated);
  onProfileUpdatedRef.current = onProfileUpdated;

  const grantPackageRewardOnce = (orderId: string, pkg: ShopPackage) => {
    if (rewardedOrdersRef.current.has(orderId)) return;
    rewardedOrdersRef.current.add(orderId);
    const current = profileRef.current;
    const nextProfile: PlayerProfile =
      pkg.kind === 'sini'
        ? { ...current, totalSini: current.totalSini + pkg.amount }
        : { ...current, totalRekebots: current.totalRekebots + pkg.amount };
    profileRef.current = nextProfile;
    onProfileUpdatedRef.current(nextProfile);
  };

  useEffect(() => {
    let cancelled = false;
    fetchShopStatus().then((res) => {
      if (!cancelled) setShopStatus(res);
    });
    return () => {
      cancelled = true;
      invoiceCleanupRef.current?.();
      invoiceCleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (
      !activeOrder ||
      (activeOrder.status !== 'pending' &&
        !(activeOrder.status === 'paid' && !activeOrder.profileSynced))
    ) {
      return;
    }

    let cancelled = false;
    let attempts = 0;
    const poll = async () => {
      attempts += 1;
      const res = await fetchShopOrderStatus(activeOrder.orderId);
      if (cancelled) return;
      if (res.order?.status === 'paid') {
        if (res.profile) {
          rewardedOrdersRef.current.add(activeOrder.orderId);
          profileRef.current = res.profile;
          onProfileUpdatedRef.current(res.profile);
        } else {
          grantPackageRewardOnce(activeOrder.orderId, activeOrder.pkg);
        }
        if (activeOrder.status !== 'paid') {
          audioManager.playIntroCelebrate();
        }
        setNotice(null);
        setActiveOrder((prev) =>
          prev && prev.orderId === activeOrder.orderId
            ? { ...prev, status: 'paid', profileSynced: true }
            : prev,
        );
      } else if (res.order?.status === 'failed' && activeOrder.status === 'pending') {
        setNotice(null);
        setActiveOrder((prev) =>
          prev && prev.orderId === activeOrder.orderId
            ? { ...prev, status: 'failed' }
            : prev,
        );
      } else if (activeOrder.status === 'pending' || attempts < 6) {
        pollTimerRef.current = window.setTimeout(poll, activeOrder.status === 'paid' ? 1200 : 2500);
      }
    };

    pollTimerRef.current = window.setTimeout(
      poll,
      activeOrder.status === 'paid' ? 400 : 2500,
    );
    return () => {
      cancelled = true;
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [activeOrder?.orderId, activeOrder?.status, activeOrder?.profileSynced]);

  const handleBuyPackage = async (pkg: ShopPackage) => {
    audioManager.playMenuClick();
    setNotice(null);

    if (!isSignedIn) {
      setNotice({
        tone: 'error',
        authRequired: true,
        message: 'Sign in with Telegram to purchase with Telegram Stars.',
      });
      return;
    }

    setBusyPackageId(pkg.id);
    try {
      const res = await createStarsInvoice(pkg.id);
      if (!res.ok) {
        if (res.setupRequired) {
          setNotice({
            tone: 'setup',
            webhookUrl: res.webhookUrl || shopStatus?.webhookUrl,
            message:
              res.error ||
              'Telegram Stars payments require TELEGRAM_BOT_TOKEN in Settings > Secrets.',
          });
        } else {
          setNotice({
            tone: 'error',
            authRequired: res.authRequired,
            message: res.error || 'Unable to create Telegram Stars invoice.',
          });
        }
        return;
      }

      if (!res.orderId || !res.invoiceUrl || !isValidTelegramInvoiceUrl(res.invoiceUrl)) {
        setNotice({
          tone: 'error',
          message: 'Telegram returned an invalid invoice link.',
        });
        return;
      }

      const orderId = res.orderId;
      setActiveOrder({
        orderId,
        invoiceUrl: res.invoiceUrl,
        pkg,
        status: 'pending',
        profileSynced: false,
      });

      invoiceCleanupRef.current?.();
      invoiceCleanupRef.current = null;

      const openedNatively = tryOpenTelegramNativeInvoice(
        res.invoiceUrl,
        (status) => {
          if (status === 'cancelled' || status === 'failed') {
            setNotice(null);
            setActiveOrder((prev) =>
              prev && prev.orderId === orderId ? { ...prev, status } : prev,
            );
          } else if (status === 'paid') {
            setNotice(null);
            grantPackageRewardOnce(orderId, pkg);
            audioManager.playIntroCelebrate();
            setActiveOrder((prev) =>
              prev && prev.orderId === orderId
                ? { ...prev, status: 'paid', profileSynced: false }
                : prev,
            );
          }
        },
        {
          onCleanup: (cleanup) => {
            invoiceCleanupRef.current = cleanup;
          },
        },
      );

      if (!openedNatively) {
        // External browser: safe clickable https://t.me/ link renders below while polling order status
        setNotice(null);
      }
    } catch {
      setNotice({
        tone: 'error',
        message: 'Network error starting Telegram Stars checkout.',
      });
    } finally {
      setBusyPackageId(null);
    }
  };

  const packages = activeTab === 'sini' ? SINI_SHOP_PACKAGES : REKEBOT_SHOP_PACKAGES;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.shopTitle}
      data-testid="shop-modal"
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-3 select-none"
    >
      <div
        dir={languageMeta.dir}
        className="w-full max-w-[360px] max-h-[88%] flex flex-col rounded-2xl bg-[#261409]/98 border-2 border-[#f59e0b] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 bg-[#1d0f06] border-b border-[#78350f] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Star className="w-5 h-5 fill-[#facc15] text-[#facc15] shrink-0" />
            <h2 className="font-laser uppercase text-lg text-[#fde047] leading-none truncate">
              {t.shopTitle}
            </h2>
          </div>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              aria-label={t.close}
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-[#261409] border border-[#78350f] flex items-center justify-center text-[#fde68a] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-3 pt-2.5 shrink-0">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#1a0d05] border border-[#78350f]/80">
            <button
              type="button"
              data-testid="shop-tab-sini"
              onClick={() => {
                audioManager.playMenuClick();
                setActiveTab('sini');
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'sini'
                  ? 'bg-[#f59e0b] text-[#231208] shadow-md'
                  : 'text-[#fde68a]/75 hover:text-[#fde68a] hover:bg-[#2c1507]'
              }`}
            >
              <SiniSvgIcon className="w-4 h-4 shrink-0" />
              <span>{t.siniPacks}</span>
            </button>

            <button
              type="button"
              data-testid="shop-tab-rekebot"
              onClick={() => {
                audioManager.playMenuClick();
                setActiveTab('rekebot');
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'rekebot'
                  ? 'bg-[#f59e0b] text-[#231208] shadow-md'
                  : 'text-[#fde68a]/75 hover:text-[#fde68a] hover:bg-[#2c1507]'
              }`}
            >
              <RekebotSvgIcon className="w-4 h-4 shrink-0" />
              <span>{t.rekebotPacks}</span>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {/* Unconfigured Setup Banner */}
          {shopStatus && !shopStatus.configured && (
            <div
              data-testid="shop-setup-notice"
              className="rounded-xl bg-[#1a0d05] border border-[#f59e0b]/70 p-2.5 text-[11px] text-[#fde68a]/90 space-y-1.5"
            >
              <div className="font-bold text-[#facc15]">Telegram Stars Setup Required</div>
              <p className="leading-snug text-[#fde68a]/80">
                Add <code className="text-[#fde047] font-mono">TELEGRAM_BOT_TOKEN</code> (and
                optional <code className="text-[#fde047] font-mono">TELEGRAM_WEBHOOK_SECRET</code>)
                in Settings → Secrets, then point your bot webhook to:
              </p>
              <div className="px-2 py-1 rounded bg-black/50 border border-[#78350f] font-mono text-[10px] text-[#7dd3fc] break-all">
                {shopStatus.webhookUrl}
              </div>
            </div>
          )}

          {/* Telegram Stars Invoice Status Card */}
          {activeOrder && (
            <div
              data-testid="shop-pending-order"
              data-order-status={activeOrder.status}
              className={`rounded-xl border p-3 space-y-2 ${
                activeOrder.status === 'paid'
                  ? 'bg-[#14532d]/70 border-[#4ade80]/85'
                  : activeOrder.status === 'cancelled' || activeOrder.status === 'failed'
                    ? 'bg-[#450a0a]/75 border-[#f87171]/80'
                    : 'bg-[#0c4a6e]/40 border-[#38bdf8]/80'
              }`}
            >
              {activeOrder.status === 'pending' ? (
                <>
                  <div className="flex items-center gap-2 text-xs font-bold text-[#e0f2fe]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#7dd3fc] shrink-0" />
                    <span>Waiting for {activeOrder.pkg.starsPrice} Stars payment…</span>
                  </div>
                  <p className="text-[11px] text-[#bae6fd]/90 leading-snug">
                    Complete your Telegram Stars invoice for <strong>{activeOrder.pkg.title}</strong>.
                    Your balance will update automatically once Telegram confirms payment.
                  </p>
                  {isValidTelegramInvoiceUrl(activeOrder.invoiceUrl) && (
                    <a
                      href={activeOrder.invoiceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-bold"
                    >
                      <TelegramSvgIcon className="w-4 h-4 shrink-0" />
                      <span>Open Telegram Invoice</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  )}
                </>
              ) : activeOrder.status === 'paid' ? (
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#dcfce7]">
                      <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" />
                      <span>Payment successful! Thank you for your purchase.</span>
                    </div>
                    <p className="text-[11px] text-[#bbf7d0]/90 leading-snug">
                      <strong>{activeOrder.pkg.title}</strong> has been added to your account.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="shop-order-dismiss"
                    aria-label="Dismiss payment status"
                    onClick={() => {
                      audioManager.playMenuClick();
                      setActiveOrder(null);
                    }}
                    className="w-6 h-6 rounded-lg bg-black/25 border border-[#4ade80]/40 flex items-center justify-center text-[#bbf7d0] hover:text-white shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#fecaca]">
                      <AlertCircle className="w-4 h-4 text-[#f87171] shrink-0" />
                      <span>Purchase has been cancelled</span>
                    </div>
                    <p className="text-[11px] text-[#fecaca]/85 leading-snug">
                      No Stars were charged for <strong>{activeOrder.pkg.title}</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="shop-order-dismiss"
                    aria-label="Dismiss payment status"
                    onClick={() => {
                      audioManager.playMenuClick();
                      setActiveOrder(null);
                    }}
                    className="w-6 h-6 rounded-lg bg-black/25 border border-[#f87171]/40 flex items-center justify-center text-[#fecaca] hover:text-white shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Status / Error / Success Notice */}
          {notice && (
            <div
              data-testid="shop-notice"
              className={`rounded-xl p-2.5 text-[11px] space-y-1.5 border ${
                notice.tone === 'success'
                  ? 'bg-[#14532d]/60 border-[#4ade80]/70 text-[#dcfce7]'
                  : notice.tone === 'setup'
                    ? 'bg-[#1a0d05] border-[#f59e0b]/80 text-[#fde68a]'
                    : 'bg-[#450a0a]/70 border-[#f87171]/70 text-[#fecaca]'
              }`}
            >
              <div className="flex items-start gap-1.5 leading-snug">
                {notice.tone === 'success' && (
                  <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
                )}
                <span>{notice.message}</span>
              </div>
              {notice.webhookUrl && (
                <div className="px-2 py-1 rounded bg-black/50 border border-[#78350f] font-mono text-[10px] text-[#7dd3fc] break-all">
                  {notice.webhookUrl}
                </div>
              )}
              {notice.authRequired && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-bold cursor-pointer"
                >
                  <TelegramSvgIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.signIn}</span>
                </button>
              )}
            </div>
          )}

          {/* Compact Package List */}
          <div className="flex flex-col gap-1.5">
            {packages.map((pkg) => {
              const isBusy = busyPackageId === pkg.id;
              return (
                <div
                  key={pkg.id}
                  data-testid={`shop-pack-${pkg.id}`}
                  className="rounded-xl bg-[#1a0d05] border border-[#78350f] px-2.5 py-2 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#261409] border border-[#d97706]/60 flex items-center justify-center shrink-0">
                      {pkg.kind === 'sini' ? (
                        <SiniSvgIcon className="w-6 h-6" />
                      ) : (
                        <RekebotSvgIcon className="w-6 h-6" />
                      )}
                    </div>
                    <div className="font-laser text-base text-[#fff8eb] leading-none truncate">
                      {pkg.title}
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid={`shop-buy-${pkg.id}`}
                    disabled={isBusy}
                    onClick={() => handleBuyPackage(pkg)}
                    className="min-w-[70px] py-1.5 px-2.5 rounded-lg bg-gradient-to-r from-[#0284c7] to-[#0ea5e9] hover:from-[#0369a1] hover:to-[#0284c7] disabled:opacity-70 text-white text-xs font-extrabold flex items-center justify-center gap-1 shadow cursor-pointer tabular-nums shrink-0"
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Star className="w-3.5 h-3.5 fill-[#fde047] text-[#fde047] shrink-0" />
                    )}
                    <span>{pkg.starsPrice}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
