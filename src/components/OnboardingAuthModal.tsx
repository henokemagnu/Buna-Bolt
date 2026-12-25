import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  LogIn,
  UserPlus,
  X,
} from 'lucide-react';
import { processAvatarUploadFile } from '../services/avatarUpload';
import {
  clearSignupCodeCooldown,
  computeRemainingCooldownSeconds,
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY_NAME,
  GENDER_OPTIONS,
  isValidSignupVerificationCodeFormat,
  loadSignupCodeCooldown,
  ONBOARDING_MAX_AGE,
  ONBOARDING_MIN_AGE,
  PRESET_AVATARS,
  saveSignupCodeCooldown,
  SIGNUP_CODE_COOLDOWN_MS,
  SIGNUP_CODE_COOLDOWN_SECONDS,
  SIGNUP_CODE_EXPIRED_MESSAGE,
  SIGNUP_CODE_MISMATCH_MESSAGE,
  TELEGRAM_AUTH_ERRORS,
  TELEGRAM_BOT_URL,
  validateOnboardingAge,
  type OnboardingGender,
} from '../services/profileHelpers';
import {
  cancelTelegramRegistration,
  completeTelegramAccountCreation,
  getTelegramMiniAppUser,
  sendTelegramSignupCode,
  setMiniAppSignedOutThisSession,
  signInWithTelegramMiniApp,
  TelegramAuthError,
  type PendingTelegramRegistration,
  type SignupVerificationCodeResult,
  type TelegramUser,
} from '../services/telegramAuth';
import {
  getLocalUserByTelegramId,
  sanitizeAccountDisplayName,
  saveSessionFromUserRecord,
  type BunaBoltSessionRecord,
} from '../services/userStore';
import { SiniSvgIcon, TelegramSvgIcon } from './BunaIcons';

type AuthStep = 'choice' | 'complete-profile' | 'verify-code';

interface OnboardingAuthModalProps {
  onAuthenticated: (session: BunaBoltSessionRecord, telegramUser: TelegramUser) => void;
}

export function OnboardingAuthModal({ onAuthenticated }: OnboardingAuthModalProps) {
  const miniAppUser = useMemo(() => getTelegramMiniAppUser(), []);
  const [step, setStep] = useState<AuthStep>('choice');
  const [busyAction, setBusyAction] = useState<
    'signin' | 'signup' | 'profile' | 'send-code' | 'verify-code' | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Sign-Up pending state & Complete Profile fields
  const [pendingReg, setPendingReg] = useState<PendingTelegramRegistration | null>(null);
  const [fullName, setFullName] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [ageInput, setAgeInput] = useState('');
  const [gender, setGender] = useState<OnboardingGender>('Male');
  const [country, setCountry] = useState<string>(DEFAULT_COUNTRY_NAME);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // 6-digit Bot Inbox Verification step state
  const [verificationCodeInput, setVerificationCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeDeliveryInfo, setCodeDeliveryInfo] = useState<SignupVerificationCodeResult | null>(null);
  const [cooldownExpiresAtMs, setCooldownExpiresAtMs] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const tgId = pendingReg?.telegramUser?.telegramId;
    if (!tgId) {
      setCooldownExpiresAtMs(null);
      setRemainingSeconds(0);
      return;
    }
    const existing = loadSignupCodeCooldown(tgId);
    if (existing && existing.remainingSeconds > 0) {
      setCooldownExpiresAtMs(existing.expiresAtMs);
      setRemainingSeconds(existing.remainingSeconds);
    } else {
      setCooldownExpiresAtMs(null);
      setRemainingSeconds(0);
    }
  }, [pendingReg?.telegramUser?.telegramId]);

  useEffect(() => {
    if (cooldownExpiresAtMs === null) {
      setRemainingSeconds(0);
      return;
    }
    const initial = computeRemainingCooldownSeconds(cooldownExpiresAtMs);
    setRemainingSeconds(initial);
    if (initial <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      const next = computeRemainingCooldownSeconds(cooldownExpiresAtMs);
      setRemainingSeconds(next);
      if (next <= 0) {
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [cooldownExpiresAtMs]);

  const miniAppPreviewName = useMemo(() => {
    if (!miniAppUser) return '';
    const joined = [miniAppUser.first_name, miniAppUser.last_name]
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
      .map((part) => part.trim())
      .join(' ');
    return sanitizeAccountDisplayName(joined || miniAppUser.username || '');
  }, [miniAppUser]);

  const handleSignInClick = async () => {
    if (!miniAppUser || busyAction) return;
    setActionError(null);
    setBusyAction('signin');
    setMiniAppSignedOutThisSession(false);

    try {
      const result = await signInWithTelegramMiniApp('signin');
      if (result.status === 'no_account' || result.status === 'needs_registration') {
        if (result.status === 'needs_registration') {
          void cancelTelegramRegistration(result.pendingRegistrationToken);
        }
        setActionError(TELEGRAM_AUTH_ERRORS.NO_ACCOUNT_FOR_TELEGRAM);
        return;
      }
      if (result.status === 'account_exists') {
        setActionError(TELEGRAM_AUTH_ERRORS.NO_ACCOUNT_FOR_TELEGRAM);
        return;
      }

      const account =
        result.account ??
        getLocalUserByTelegramId(result.user.telegramId) ?? {
          uid: result.user.uid,
          telegramId: result.user.telegramId,
          displayName: result.user.displayName,
          name: result.user.displayName,
          username: result.user.username,
          photoUrl: result.user.photoUrl,
          authMethod: 'telegram' as const,
          createdAt: new Date().toISOString(),
        };
      const session = saveSessionFromUserRecord(account);
      onAuthenticated(session, result.user);
    } catch (err) {
      setActionError(
        err instanceof TelegramAuthError
          ? err.message
          : 'Unable to sign in with Telegram right now. Please try again.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignUpClick = async () => {
    if (!miniAppUser || busyAction) return;
    setActionError(null);
    setProfileError(null);
    setPhotoError(null);
    setBusyAction('signup');
    setMiniAppSignedOutThisSession(false);

    try {
      const result = await signInWithTelegramMiniApp('signup');
      if (result.status === 'account_exists' || result.status === 'authenticated') {
        setActionError(TELEGRAM_AUTH_ERRORS.ACCOUNT_EXISTS_FOR_TELEGRAM);
        return;
      }
      if (result.status !== 'needs_registration') {
        setActionError('Unable to start Telegram registration. Please try again.');
        return;
      }

      const tg = result.telegramUser;
      const prefilledName =
        miniAppPreviewName ||
        (tg.displayName && tg.displayName !== 'Telegram Runner' ? tg.displayName : '') ||
        result.suggestedDisplayName;

      setPendingReg({
        telegramUser: tg,
        pendingRegistrationToken: result.pendingRegistrationToken,
        suggestedDisplayName: prefilledName,
      });
      setFullName(prefilledName);
      setPhotoUrl(tg.photoUrl ?? (typeof miniAppUser.photo_url === 'string' ? miniAppUser.photo_url : null));
      setAgeInput('');
      setGender('Male');
      setCountry(DEFAULT_COUNTRY_NAME);
      setStep('complete-profile');
    } catch (err) {
      setActionError(
        err instanceof TelegramAuthError
          ? err.message
          : 'Unable to verify your Telegram account. Please try again.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingPhoto(true);
    try {
      const resizedDataUrl = await processAvatarUploadFile(file);
      setPhotoUrl(resizedDataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleFinishProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingReg || busyAction) return;
    setProfileError(null);
    setCodeError(null);

    const cleanName = sanitizeAccountDisplayName(fullName);
    if (!cleanName) {
      setProfileError('Please enter your name.');
      return;
    }

    const ageCheck = validateOnboardingAge(ageInput);
    if (!ageCheck.valid) {
      setProfileError(ageCheck.error);
      return;
    }

    const tgId = pendingReg.telegramUser.telegramId;
    const existingCooldown = loadSignupCodeCooldown(tgId);
    if (existingCooldown && existingCooldown.remainingSeconds > 0) {
      setFullName(cleanName);
      setCooldownExpiresAtMs(existingCooldown.expiresAtMs);
      setRemainingSeconds(existingCooldown.remainingSeconds);
      setVerificationCodeInput('');
      setCodeError(null);
      setStep('verify-code');
      return;
    }

    setBusyAction('send-code');
    try {
      const delivery = await sendTelegramSignupCode(pendingReg.pendingRegistrationToken);
      const nowMs = Date.now();
      const sentAtMs = typeof delivery.sentAt === 'number' ? delivery.sentAt : nowMs;
      const expiresAtMs =
        typeof delivery.expiresAt === 'number'
          ? delivery.expiresAt
          : sentAtMs + SIGNUP_CODE_COOLDOWN_MS;
      saveSignupCodeCooldown(tgId, sentAtMs, expiresAtMs);
      setCooldownExpiresAtMs(expiresAtMs);
      setRemainingSeconds(
        computeRemainingCooldownSeconds(expiresAtMs, nowMs) || SIGNUP_CODE_COOLDOWN_SECONDS,
      );
      setFullName(cleanName);
      setCodeDeliveryInfo(delivery);
      setVerificationCodeInput('');
      setCodeError(null);
      setStep('verify-code');
    } catch (err) {
      if (err instanceof TelegramAuthError && err.rateLimited) {
        const nowMs = Date.now();
        const expiresAtMs =
          typeof err.expiresAt === 'number'
            ? err.expiresAt
            : nowMs + (err.retryAfterSeconds ?? SIGNUP_CODE_COOLDOWN_SECONDS) * 1000;
        const sentAtMs =
          typeof err.sentAt === 'number' ? err.sentAt : expiresAtMs - SIGNUP_CODE_COOLDOWN_MS;
        saveSignupCodeCooldown(tgId, sentAtMs, expiresAtMs);
        setCooldownExpiresAtMs(expiresAtMs);
        setRemainingSeconds(computeRemainingCooldownSeconds(expiresAtMs, nowMs));
        setFullName(cleanName);
        setVerificationCodeInput('');
        setCodeError(null);
        setStep('verify-code');
      } else {
        setProfileError(
          err instanceof Error
            ? err.message
            : 'Unable to send Telegram verification code. Please try again.',
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleResendSignupCode = async () => {
    if (!pendingReg || busyAction || remainingSeconds > 0) return;
    setCodeError(null);
    setBusyAction('send-code');
    const tgId = pendingReg.telegramUser.telegramId;
    try {
      const delivery = await sendTelegramSignupCode(pendingReg.pendingRegistrationToken);
      const nowMs = Date.now();
      const sentAtMs = typeof delivery.sentAt === 'number' ? delivery.sentAt : nowMs;
      const expiresAtMs =
        typeof delivery.expiresAt === 'number'
          ? delivery.expiresAt
          : sentAtMs + SIGNUP_CODE_COOLDOWN_MS;
      saveSignupCodeCooldown(tgId, sentAtMs, expiresAtMs);
      setCooldownExpiresAtMs(expiresAtMs);
      setRemainingSeconds(
        computeRemainingCooldownSeconds(expiresAtMs, nowMs) || SIGNUP_CODE_COOLDOWN_SECONDS,
      );
      setCodeDeliveryInfo(delivery);
      setVerificationCodeInput('');
    } catch (err) {
      if (err instanceof TelegramAuthError && err.rateLimited) {
        const nowMs = Date.now();
        const expiresAtMs =
          typeof err.expiresAt === 'number'
            ? err.expiresAt
            : nowMs + (err.retryAfterSeconds ?? SIGNUP_CODE_COOLDOWN_SECONDS) * 1000;
        const sentAtMs =
          typeof err.sentAt === 'number' ? err.sentAt : expiresAtMs - SIGNUP_CODE_COOLDOWN_MS;
        saveSignupCodeCooldown(tgId, sentAtMs, expiresAtMs);
        setCooldownExpiresAtMs(expiresAtMs);
        setRemainingSeconds(computeRemainingCooldownSeconds(expiresAtMs, nowMs));
      }
      setCodeError(
        err instanceof Error ? err.message : 'Unable to resend verification code.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifySignupCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingReg || busyAction) return;
    setCodeError(null);

    const cleanCode = verificationCodeInput.trim();
    if (!isValidSignupVerificationCodeFormat(cleanCode)) {
      setCodeError(SIGNUP_CODE_MISMATCH_MESSAGE);
      return;
    }

    if (cooldownExpiresAtMs !== null && Date.now() >= cooldownExpiresAtMs) {
      setRemainingSeconds(0);
      setCodeError(SIGNUP_CODE_EXPIRED_MESSAGE);
      return;
    }

    if (codeDeliveryInfo?.fallbackCode && cleanCode !== codeDeliveryInfo.fallbackCode) {
      setCodeError(SIGNUP_CODE_MISMATCH_MESSAGE);
      return;
    }

    const cleanName = sanitizeAccountDisplayName(fullName);
    const ageCheck = validateOnboardingAge(ageInput);
    if (!cleanName || !ageCheck.valid) {
      setStep('complete-profile');
      return;
    }

    setBusyAction('verify-code');
    try {
      const created = await completeTelegramAccountCreation({
        pendingRegistrationToken: pendingReg.pendingRegistrationToken,
        verificationCode: cleanCode,
        displayName: cleanName,
        photoUrl,
        age: ageCheck.age,
        gender,
        country,
      });
      clearSignupCodeCooldown(pendingReg.telegramUser.telegramId);
      const session = saveSessionFromUserRecord(created.account);
      onAuthenticated(session, created.user);
    } catch (err) {
      setCodeError(
        err instanceof Error
          ? err.message
          : SIGNUP_CODE_MISMATCH_MESSAGE,
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackFromProfile = () => {
    if (busyAction) return;
    if (step === 'verify-code') {
      setCodeError(null);
      setStep('complete-profile');
      return;
    }
    if (pendingReg?.pendingRegistrationToken) {
      void cancelTelegramRegistration(pendingReg.pendingRegistrationToken);
    }
    setPendingReg(null);
    setCodeDeliveryInfo(null);
    setVerificationCodeInput('');
    setCodeError(null);
    setProfileError(null);
    setPhotoError(null);
    setActionError(null);
    setStep('choice');
  };

  const isBusy = busyAction !== null;

  return (
    <div
      data-testid="onboarding-auth-backdrop"
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-3.5 animate-modal-backdrop-in"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buna Bolt Telegram Account"
        data-testid="onboarding-auth-modal"
        className="w-full max-w-sm max-h-[92vh] overflow-y-auto rounded-3xl bg-[#261409] border-2 border-[#f59e0b] p-5 shadow-2xl animate-modal-pop-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 mb-3">
          {step === 'complete-profile' || step === 'verify-code' ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleBackFromProfile}
              aria-label="Back"
              className="w-9 h-9 rounded-full bg-[#1a0d05] hover:bg-[#381d0e] border border-[#78350f] text-[#fde68a] flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-9 h-9" />
          )}

          <div className="flex items-center gap-1.5">
            <SiniSvgIcon className="w-6 h-6" />
            <span className="font-laser uppercase text-xl text-[#fde047] leading-none">
              Buna Bolt
            </span>
          </div>

          <div className="w-9 h-9" />
        </div>

        {/* Outside Telegram Browser Fallback */}
        {!miniAppUser ? (
          <div className="text-center" data-testid="auth-open-in-telegram">
            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-[#1a0d05] border-2 border-[#f59e0b]/75 flex items-center justify-center">
              <TelegramSvgIcon className="w-8 h-8" />
            </div>
            <h2 className="font-laser uppercase text-2xl text-[#fde047] mb-2">
              Open in Telegram
            </h2>
            <p className="text-xs font-semibold text-[#fde68a]/85 leading-relaxed mb-5">
              Please open Buna Bolt inside our Telegram bot to sign in or create your account seamlessly with Telegram.
            </p>
            <a
              href={TELEGRAM_BOT_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="auth-open-bot-link"
              className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-[#0088cc] hover:bg-[#009be6] active:scale-[0.98] text-white font-laser uppercase text-base leading-none border border-[#7dd3fc]/70 shadow-[0_3px_0_#075985] flex items-center justify-center gap-2 cursor-pointer"
            >
              <TelegramSvgIcon className="w-5 h-5 shrink-0" />
              <span>Open @bunaboltgame</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>
          </div>
        ) : step === 'choice' ? (
          /* Inside Telegram Mini App: Sign-In / Sign-Up Choice */
          <div className="text-center" data-testid="auth-step-choice">
            <div className="flex flex-col items-center gap-2 mb-4">
              <div className="w-14 h-14 rounded-full bg-[#381d0e] border-2 border-[#f59e0b] overflow-hidden flex items-center justify-center">
                {miniAppUser.photo_url ? (
                  <img
                    src={miniAppUser.photo_url}
                    alt={miniAppPreviewName || 'Telegram avatar'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <TelegramSvgIcon className="w-7 h-7" />
                )}
              </div>
              <div>
                <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight">
                  Welcome Runner
                </h2>
                <p className="text-xs font-semibold text-[#fde68a]/80 mt-0.5">
                  {miniAppUser.username
                    ? `@${miniAppUser.username}`
                    : miniAppPreviewName || 'Telegram Account Ready'}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                disabled={isBusy}
                data-testid="auth-choice-signin-btn"
                onClick={() => void handleSignInClick()}
                className="w-full min-h-[48px] py-3 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 active:scale-[0.98] text-[#231208] font-laser uppercase text-lg leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center gap-2 cursor-pointer"
              >
                {busyAction === 'signin' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Checking...
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5" />
                    Sign-In
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isBusy}
                data-testid="auth-choice-signup-btn"
                onClick={() => void handleSignUpClick()}
                className="w-full min-h-[48px] py-3 rounded-xl bg-[#381d0e] hover:bg-[#4a2612] disabled:opacity-60 active:scale-[0.98] border-2 border-[#d97706] text-[#fef3c7] font-laser uppercase text-lg leading-none flex items-center justify-center gap-2 cursor-pointer"
              >
                {busyAction === 'signup' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Checking...
                  </>
                ) : (
                  <>
                    <UserPlus className="w-5 h-5" />
                    Sign-Up
                  </>
                )}
              </button>
            </div>

            {actionError && (
              <p
                role="alert"
                data-testid="auth-action-error"
                className="mt-3 flex items-start justify-center gap-1.5 text-left text-xs font-bold text-[#f87171] leading-snug"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </p>
            )}

            <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#fde68a]/70">
              <TelegramSvgIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Instant free Telegram Mini App login</span>
            </div>
          </div>
        ) : step === 'complete-profile' ? (
          /* Inside Telegram Mini App: Complete Profile Step (Sign-Up) */
          <form
            data-testid="auth-step-complete-profile"
            onSubmit={handleFinishProfile}
            className="flex flex-col gap-3"
          >
            <div className="text-center">
              <div className="inline-flex items-center gap-1 rounded-full bg-[#1a0d05] border border-[#f59e0b]/60 px-2.5 py-0.5 text-[10px] font-bold text-[#4ade80] mb-1.5">
                <CheckCircle2 className="w-3 h-3" />
                {pendingReg?.telegramUser.username
                  ? `Verified @${pendingReg.telegramUser.username}`
                  : 'Telegram Account Verified'}
              </div>
              <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight">
                Complete Profile
              </h2>
            </div>

            {/* Photo (pre-filled from Telegram, editable) */}
            <div className="rounded-2xl bg-[#1a0d05] border border-[#78350f] p-3">
              <div className="flex items-center gap-3">
                <div className="relative w-14 h-14 rounded-full bg-[#381d0e] border-2 border-[#f59e0b] overflow-hidden shrink-0 flex items-center justify-center">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt="Profile avatar preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-6 h-6 text-[#fde68a]/60" />
                  )}
                  {photoUrl && (
                    <button
                      type="button"
                      aria-label="Remove photo"
                      onClick={() => setPhotoUrl(null)}
                      className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#7f1d1d] border border-[#f87171] text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#fcd34d] mb-1">
                    Photo <span className="text-[#fde68a]/50 normal-case font-medium">(editable)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-[#381d0e] hover:bg-[#4a2612] border border-[#d97706]/60 text-[11px] font-bold text-[#fef3c7] cursor-pointer disabled:opacity-60"
                    >
                      {uploadingPhoto ? 'Loading...' : 'Upload'}
                    </button>
                    {PRESET_AVATARS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        aria-label={`Choose ${preset.label} avatar`}
                        onClick={() => {
                          setPhotoUrl(preset.dataUrl);
                          setPhotoError(null);
                        }}
                        className={`w-7 h-7 rounded-full overflow-hidden border-2 cursor-pointer transition-transform hover:scale-105 ${
                          photoUrl === preset.dataUrl ? 'border-[#fde047] scale-105' : 'border-[#78350f]'
                        }`}
                      >
                        <img src={preset.dataUrl} alt={preset.label} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleAvatarFileChange}
                  />
                </div>
              </div>
              {photoError && (
                <p className="mt-2 text-[11px] font-bold text-[#f87171]">{photoError}</p>
              )}
            </div>

            {/* Name */}
            <div>
              <label
                htmlFor="buna-profile-name"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#fcd34d] mb-1"
              >
                Name
              </label>
              <input
                id="buna-profile-name"
                data-testid="auth-profile-name-input"
                type="text"
                required
                maxLength={40}
                placeholder="Your runner name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setProfileError(null);
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-3 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35"
              />
            </div>

            {/* Age & Country */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="buna-profile-age"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#fcd34d] mb-1"
                >
                  Age
                </label>
                <input
                  id="buna-profile-age"
                  data-testid="auth-profile-age-input"
                  type="number"
                  required
                  min={ONBOARDING_MIN_AGE}
                  max={ONBOARDING_MAX_AGE}
                  step={1}
                  placeholder="24"
                  value={ageInput}
                  onChange={(e) => {
                    setAgeInput(e.target.value);
                    setProfileError(null);
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-3 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35 tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="buna-profile-country"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#fcd34d] mb-1"
                >
                  Country
                </label>
                <select
                  id="buna-profile-country"
                  data-testid="auth-profile-country-select"
                  value={country}
                  onChange={(e) => {
                    setCountry(e.target.value);
                    setProfileError(null);
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-2 text-xs font-bold text-[#fff8eb] cursor-pointer"
                >
                  {COUNTRY_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.name} className="bg-[#1a0d05] text-[#fff8eb]">
                      {opt.flag} {opt.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Gender */}
            <div>
              <label
                htmlFor="buna-profile-gender"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#fcd34d] mb-1"
              >
                Gender
              </label>
              <select
                id="buna-profile-gender"
                data-testid="auth-profile-gender-select"
                value={gender}
                onChange={(e) => {
                  setGender(e.target.value as OnboardingGender);
                  setProfileError(null);
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-3 text-sm font-bold text-[#fff8eb] cursor-pointer"
              >
                {GENDER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt} className="bg-[#1a0d05] text-[#fff8eb]">
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {profileError && (
              <p
                role="alert"
                data-testid="auth-profile-error"
                className="flex items-start gap-1.5 text-xs font-bold text-[#f87171] leading-snug"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{profileError}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={isBusy}
              data-testid="auth-finish-profile-btn"
              className="w-full min-h-[48px] mt-1 py-3 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 text-[#231208] font-laser uppercase text-base leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center gap-2 cursor-pointer"
            >
              {busyAction === 'send-code' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending Code...
                </>
              ) : (
                'Continue to Verify'
              )}
            </button>
          </form>
        ) : (
          /* Inside Telegram Mini App: 6-Digit Bot Inbox Verification Step */
          <form
            data-testid="auth-step-verify-code"
            onSubmit={handleVerifySignupCode}
            className="flex flex-col gap-3"
          >
            <div className="text-center space-y-1">
              <div className="mx-auto w-11 h-11 rounded-2xl bg-[#1a0d05] border border-[#38bdf8]/60 flex items-center justify-center">
                <TelegramSvgIcon className="w-6 h-6" />
              </div>
              <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight">
                Verify Bot Code
              </h2>
              <p className="text-xs font-medium text-[#fde68a]/85 leading-relaxed">
                {codeDeliveryInfo?.delivered
                  ? 'Enter the 6-digit verification code sent to your Buna Bolt Telegram bot inbox.'
                  : 'Enter your 6-digit verification code to finish creating your Buna Bolt account.'}
              </p>
            </div>

            {codeDeliveryInfo?.fallback && (
              <div
                role="status"
                data-testid="auth-signup-fallback-banner"
                className="rounded-2xl bg-[#0c1a24] border border-[#38bdf8]/60 p-3 text-xs text-[#bae6fd] space-y-1"
              >
                <div className="font-bold text-[#7dd3fc] select-all">
                  {codeDeliveryInfo.fallbackReason === 'bot_api_error'
                    ? `Dev preview code: ${codeDeliveryInfo.fallbackCode ?? ''} — Bot DM delivery failed (${codeDeliveryInfo.botApiError || 'check TELEGRAM_BOT_TOKEN'})`
                    : `Dev preview code: ${codeDeliveryInfo.fallbackCode ?? ''} — add TELEGRAM_BOT_TOKEN in Secrets for live bot DM delivery`}
                </div>
                <p className="text-[11px] leading-snug text-[#e0f2fe]/85">
                  {codeDeliveryInfo.fallbackMessage ||
                    `Your Buna Bolt verification code is: ${codeDeliveryInfo.fallbackCode}. If you didn't request this, you can safely ignore this message.`}
                </p>
              </div>
            )}

            <div>
              <label
                htmlFor="buna-signup-code"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#fcd34d] mb-1 text-center"
              >
                6-Digit Verification Code
              </label>
              <input
                id="buna-signup-code"
                data-testid="auth-signup-code-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                aria-invalid={Boolean(codeError)}
                value={verificationCodeInput}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setVerificationCodeInput(digitsOnly);
                  setCodeError(null);
                }}
                className={`w-full min-h-[48px] rounded-xl bg-[#1a0d05] border ${
                  codeError
                    ? 'border-[#f87171] focus:border-[#f87171]'
                    : 'border-[#78350f] focus:border-[#f59e0b]'
                } focus:outline-none px-4 text-center font-mono text-2xl font-extrabold tracking-[0.35em] text-[#fde047] placeholder:text-[#fde68a]/25 tabular-nums`}
              />
              {codeError && (
                <p
                  role="alert"
                  data-testid="auth-code-error"
                  className="mt-1.5 flex items-start gap-1.5 text-xs font-bold text-[#f87171] leading-snug"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{codeError}</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isBusy}
              data-testid="auth-verify-code-btn"
              className="w-full min-h-[48px] py-3 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 text-[#231208] font-laser uppercase text-base leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center gap-2 cursor-pointer"
            >
              {busyAction === 'verify-code' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                'Verify & Enter Lobby'
              )}
            </button>

            <button
              type="button"
              disabled={isBusy || remainingSeconds > 0}
              data-testid="auth-resend-code-btn"
              onClick={() => void handleResendSignupCode()}
              className="w-full min-h-[40px] py-2 rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] disabled:opacity-60 disabled:cursor-not-allowed border border-[#78350f] text-xs font-bold text-[#fde68a] tabular-nums cursor-pointer"
            >
              {busyAction === 'send-code'
                ? 'Sending...'
                : remainingSeconds > 0
                  ? `Resend 6-Digit Code (${remainingSeconds}s)`
                  : 'Resend 6-Digit Code'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

