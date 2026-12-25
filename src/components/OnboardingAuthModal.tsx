import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  LogIn,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { processAvatarUploadFile } from '../services/avatarUpload';
import {
  DEFAULT_PHONE_COUNTRY_ISO,
  filterPhoneCountries,
  formatSubscriberDigits,
  getPhoneCountryTemplate,
  normalizeToE164Phone,
  PHONE_AUTH_ERRORS,
  type PhoneCountryTemplate,
} from '../services/phoneFormat';
import {
  BOT_NOT_STARTED_MESSAGE,
  buildTelegramInitialDisplayName,
  clearSignupCodeCooldown,
  computeRemainingCooldownSeconds,
  CONTACT_PROMPT_MESSAGE,
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY_NAME,
  GENDER_OPTIONS,
  isValidSignupVerificationCodeFormat,
  loadSignupCodeCooldown,
  ONBOARDING_MAX_AGE,
  ONBOARDING_MIN_AGE,
  PHONE_SHARED_MISMATCH_MESSAGE,
  PRESET_AVATARS,
  sanitizeAvatarPhotoUrl,
  saveSignupCodeCooldown,
  SIGNUP_CODE_COOLDOWN_MS,
  SIGNUP_CODE_COOLDOWN_SECONDS,
  SIGNUP_CODE_EXPIRED_MESSAGE,
  SIGNUP_CODE_MISMATCH_MESSAGE,
  TELEGRAM_BOT_URL,
  TELEGRAM_BOT_VERIFY_URL,
  validateOnboardingAge,
  type OnboardingGender,
} from '../services/profileHelpers';
import {
  cancelTelegramRegistration,
  checkTelegramVerificationStatus,
  completeTelegramAccountCreation,
  getTelegramMiniAppUser,
  getTelegramMiniAppWebApp,
  isSafeTelegramBotUrl,
  requestContactOrSignupCode,
  sendTelegramSignupCode,
  setMiniAppSignedOutThisSession,
  TelegramAuthError,
  verifyTelegramSignupCode,
  type PendingTelegramRegistration,
  type SignupVerificationCodeResult,
  type TelegramUser,
} from '../services/telegramAuth';
import {
  sanitizeAccountDisplayName,
  saveSessionFromUserRecord,
  type BunaBoltSessionRecord,
} from '../services/userStore';
import { SiniSvgIcon, TelegramSvgIcon } from './BunaIcons';

type AuthStep =
  | 'choice'
  | 'phone-signin'
  | 'phone-signup'
  | 'verify-code'
  | 'complete-profile';

interface OnboardingAuthModalProps {
  onAuthenticated: (session: BunaBoltSessionRecord, telegramUser: TelegramUser) => void;
}

function resolveDefaultCountryNameForPhoneIso(iso: string): string {
  const match = COUNTRY_OPTIONS.find((opt) => opt.code === iso);
  return match ? match.name : DEFAULT_COUNTRY_NAME;
}

export function OnboardingAuthModal({ onAuthenticated }: OnboardingAuthModalProps) {
  // Kept strictly in background for internal telegramId linking & verification DM routing.
  // Never rendered on the pre-auth welcome card.
  const miniAppUser = useMemo(() => getTelegramMiniAppUser(), []);
  const [step, setStep] = useState<AuthStep>('choice');
  const [busyAction, setBusyAction] = useState<
    'signin' | 'signup' | 'send-code' | 'verify-code' | 'profile' | null
  >(null);

  // International phone entry state
  const [selectedCountryIso, setSelectedCountryIso] = useState<string>(DEFAULT_PHONE_COUNTRY_ISO);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [countrySearchQuery, setCountrySearchQuery] = useState('');
  const [phoneDigitsDisplay, setPhoneDigitsDisplay] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [botStartWarning, setBotStartWarning] = useState<{
    message: string;
    botUrl: string;
  } | null>(null);
  const [verifyMode, setVerifyMode] = useState<'signin' | 'signup'>('signup');
  const [contactPrompt, setContactPrompt] = useState<{
    message: string;
    botUrl: string;
    phoneE164: string;
    formatted: string;
    mode: 'signin' | 'signup';
  } | null>(null);
  const [mismatchBotUrl, setMismatchBotUrl] = useState<string | null>(null);
  const autoCheckInFlightRef = useRef(false);
  const lastAutoCheckMsRef = useRef(0);
  const [verifiedPhoneFormatted, setVerifiedPhoneFormatted] = useState<string>('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);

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

  const selectedTemplate = useMemo(
    () => getPhoneCountryTemplate(selectedCountryIso),
    [selectedCountryIso],
  );

  const filteredCountries = useMemo(
    () => filterPhoneCountries(countrySearchQuery),
    [countrySearchQuery],
  );

  // Manage full-card country overlay focus & Escape close
  useEffect(() => {
    if (!countryPickerOpen) return;
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setCountryPickerOpen(false);
        setCountrySearchQuery('');
        window.setTimeout(() => phoneInputRef.current?.focus(), 30);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [countryPickerOpen]);

  // Hydrate 60-second cooldown for the background Telegram account
  useEffect(() => {
    const tgId = pendingReg?.telegramUser?.telegramId ?? (miniAppUser ? String(miniAppUser.id) : '');
    if (!tgId) {
      setCooldownExpiresAtMs(null);
      setRemainingSeconds(0);
      return;
    }
    const existing = loadSignupCodeCooldown(tgId);
    if (existing && existing.remainingSeconds > 0) {
      setCooldownExpiresAtMs(existing.expiresAtMs);
      setRemainingSeconds(existing.remainingSeconds);
    }
  }, [pendingReg?.telegramUser?.telegramId, miniAppUser]);

  // Live 1-second cooldown countdown (stops interval cleanly at 0 while preserving expiresAtMs)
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

  const handleOpenPhoneStep = (mode: 'signin' | 'signup') => {
    if (busyAction) return;
    setMiniAppSignedOutThisSession(false);
    setPhoneError(null);
    setBotStartWarning(null);
    setContactPrompt(null);
    setMismatchBotUrl(null);
    setCountryPickerOpen(false);
    setCountrySearchQuery('');
    setStep(mode === 'signin' ? 'phone-signin' : 'phone-signup');
    window.setTimeout(() => phoneInputRef.current?.focus(), 60);
  };

  const handleOpenCountryPicker = () => {
    if (isBusy) return;
    setCountrySearchQuery('');
    setCountryPickerOpen(true);
  };

  const handleCloseCountryPicker = () => {
    setCountryPickerOpen(false);
    setCountrySearchQuery('');
    window.setTimeout(() => phoneInputRef.current?.focus(), 30);
  };

  const handleSelectCountryTemplate = (tpl: PhoneCountryTemplate) => {
    setSelectedCountryIso(tpl.iso);
    setPhoneDigitsDisplay((prev) => formatSubscriberDigits(prev, tpl));
    setPhoneError(null);
    setBotStartWarning(null);
    setContactPrompt(null);
    setMismatchBotUrl(null);
    setCountryPickerOpen(false);
    setCountrySearchQuery('');
    window.setTimeout(() => phoneInputRef.current?.focus(), 30);
  };

  const handlePhoneInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatSubscriberDigits(e.target.value, selectedTemplate);
    setPhoneDigitsDisplay(formatted);
    if (phoneError) setPhoneError(null);
    if (botStartWarning) setBotStartWarning(null);
    if (contactPrompt) setContactPrompt(null);
    if (mismatchBotUrl) setMismatchBotUrl(null);
  };

  const handlePhoneSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setPhoneError(null);
    setBotStartWarning(null);
    setMismatchBotUrl(null);
    setCodeError(null);

    const parsed = normalizeToE164Phone(phoneDigitsDisplay, selectedTemplate);
    if (!parsed.ok) {
      setPhoneError(parsed.error);
      return;
    }

    await runRequestContactOrCode(parsed.e164, parsed.formatted, 'signin', false);
  };

  const runRequestContactOrCode = async (
    targetE164: string,
    targetFormatted: string,
    mode: 'signin' | 'signup',
    isAutoCheck = false,
  ) => {
    if (isAutoCheck) {
      if (autoCheckInFlightRef.current || busyAction) return;
      const now = Date.now();
      if (now - lastAutoCheckMsRef.current < 1500) return;
      autoCheckInFlightRef.current = true;
      lastAutoCheckMsRef.current = now;
    } else if (busyAction) {
      return;
    }

    if (!isAutoCheck) {
      setPhoneError(null);
      setBotStartWarning(null);
      setMismatchBotUrl(null);
      setCodeError(null);
      setProfileError(null);
      setPhotoError(null);
    }

    setBusyAction(mode === 'signin' ? 'signin' : 'signup');
    try {
      const result = await requestContactOrSignupCode(targetE164, mode);

      if (result.status === 'NEEDS_CONTACT') {
        setVerifyMode(result.mode);
        setPendingReg({
          telegramUser: result.telegramUser,
          pendingRegistrationToken: result.pendingRegistrationToken,
          suggestedDisplayName: '',
          phoneNumber: result.phoneNumber,
        });
        setContactPrompt({
          message: result.message || CONTACT_PROMPT_MESSAGE,
          botUrl: isSafeTelegramBotUrl(result.botUrl)
            ? result.botUrl
            : TELEGRAM_BOT_VERIFY_URL,
          phoneE164: result.phoneNumber,
          formatted: targetFormatted,
          mode: result.mode,
        });
        return;
      }

      // status === 'CODE_SENT' (reused bot-sent code OR freshly sent DM)
      const nowMs = Date.now();
      const sentAtMs = result.sentAt;
      const expiresAtMs = result.expiresAt;
      saveSignupCodeCooldown(result.telegramUser.telegramId, sentAtMs, expiresAtMs);
      setCooldownExpiresAtMs(expiresAtMs);
      setRemainingSeconds(
        computeRemainingCooldownSeconds(expiresAtMs, nowMs) || SIGNUP_CODE_COOLDOWN_SECONDS,
      );
      setVerifyMode(result.mode);
      setPendingReg({
        telegramUser: result.telegramUser,
        pendingRegistrationToken: result.pendingRegistrationToken,
        suggestedDisplayName: '',
        phoneNumber: result.phoneNumber,
      });
      setVerifiedPhoneFormatted(targetFormatted);
      setCodeDeliveryInfo({
        delivered: result.delivered,
        fallback: result.fallback,
        sentAt: sentAtMs,
        expiresAt: expiresAtMs,
        cooldownSeconds: result.cooldownSeconds,
      });
      setContactPrompt(null);
      setMismatchBotUrl(null);
      setBotStartWarning(null);
      setVerificationCodeInput('');
      setCodeError(null);
      setStep('verify-code');
    } catch (err) {
      if (err instanceof TelegramAuthError && err.errorCode === 'BOT_NOT_STARTED') {
        setContactPrompt(null);
        setBotStartWarning({
          message: err.message || BOT_NOT_STARTED_MESSAGE,
          botUrl: isSafeTelegramBotUrl(err.botUrl) ? err.botUrl : TELEGRAM_BOT_VERIFY_URL,
        });
        return;
      }
      if (
        err instanceof TelegramAuthError &&
        (err.errorCode === 'PHONE_MISMATCH' || err.errorCode === 'PHONE_CHAT_MISMATCH')
      ) {
        setContactPrompt(null);
        setPhoneError(err.message || PHONE_SHARED_MISMATCH_MESSAGE);
        setMismatchBotUrl(
          isSafeTelegramBotUrl(err.botUrl) ? err.botUrl : TELEGRAM_BOT_VERIFY_URL,
        );
        return;
      }
      if (err instanceof TelegramAuthError && err.errorCode === 'NO_ACCOUNT') {
        setContactPrompt(null);
        setPhoneError(err.message || PHONE_AUTH_ERRORS.NO_ACCOUNT);
        return;
      }
      if (!isAutoCheck) {
        setPhoneError(
          err instanceof Error
            ? err.message
            : mode === 'signin'
              ? 'Unable to sign in right now. Please try again.'
              : 'Unable to start Sign-Up with this phone number.',
        );
      }
    } finally {
      setBusyAction(null);
      if (isAutoCheck) {
        autoCheckInFlightRef.current = false;
      }
    }
  };

  const handlePhoneSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setPhoneError(null);
    setBotStartWarning(null);
    setMismatchBotUrl(null);
    setCodeError(null);
    setProfileError(null);
    setPhotoError(null);

    const parsed = normalizeToE164Phone(phoneDigitsDisplay, selectedTemplate);
    if (!parsed.ok) {
      setPhoneError(parsed.error);
      return;
    }

    await runRequestContactOrCode(parsed.e164, parsed.formatted, 'signup', false);
  };

  const pollVerificationStatus = async (
    targetFormatted: string,
    fallbackToken: string | null,
    isManual = false,
  ) => {
    if (autoCheckInFlightRef.current) return;
    if (!isManual) {
      const now = Date.now();
      if (now - lastAutoCheckMsRef.current < 1500) return;
      lastAutoCheckMsRef.current = now;
    } else if (busyAction) {
      return;
    }

    autoCheckInFlightRef.current = true;
    if (isManual) {
      setPhoneError(null);
      setBotStartWarning(null);
      setMismatchBotUrl(null);
      setBusyAction(verifyMode === 'signin' ? 'signin' : 'signup');
    }

    try {
      const statusRes = await checkTelegramVerificationStatus();
      if (statusRes.status === 'CODE_SENT') {
        const tokenToUse = statusRes.pendingRegistrationToken || fallbackToken;
        if (tokenToUse) {
          const nowMs = Date.now();
          saveSignupCodeCooldown(
            statusRes.telegramUser.telegramId,
            statusRes.sentAt,
            statusRes.expiresAt,
          );
          setCooldownExpiresAtMs(statusRes.expiresAt);
          setRemainingSeconds(
            computeRemainingCooldownSeconds(statusRes.expiresAt, nowMs) ||
              SIGNUP_CODE_COOLDOWN_SECONDS,
          );
          setVerifyMode(statusRes.mode);
          setPendingReg({
            telegramUser: statusRes.telegramUser,
            pendingRegistrationToken: tokenToUse,
            suggestedDisplayName: '',
            phoneNumber: statusRes.phoneNumber,
          });
          setVerifiedPhoneFormatted(targetFormatted);
          setCodeDeliveryInfo({
            delivered: statusRes.delivered,
            fallback: statusRes.fallback,
            sentAt: statusRes.sentAt,
            expiresAt: statusRes.expiresAt,
            cooldownSeconds: statusRes.cooldownSeconds,
          });
          setContactPrompt(null);
          setMismatchBotUrl(null);
          setBotStartWarning(null);
          setVerificationCodeInput('');
          setCodeError(null);
          setStep('verify-code');
          return;
        }
      }

      if (statusRes.status === 'PHONE_MISMATCH') {
        setContactPrompt(null);
        setPhoneError(statusRes.error || PHONE_SHARED_MISMATCH_MESSAGE);
        setMismatchBotUrl(
          isSafeTelegramBotUrl(statusRes.botUrl) ? statusRes.botUrl : TELEGRAM_BOT_VERIFY_URL,
        );
        return;
      }

      if (isManual && contactPrompt) {
        // Fallback: if user tapped Check Now manually and no OTP is active yet, re-run request-code
        setBusyAction(null);
        autoCheckInFlightRef.current = false;
        await runRequestContactOrCode(
          contactPrompt.phoneE164,
          contactPrompt.formatted,
          contactPrompt.mode,
          false,
        );
      }
    } catch (err) {
      if (isManual) {
        setPhoneError(
          err instanceof Error
            ? err.message
            : 'Unable to check verification status right now.',
        );
      }
    } finally {
      if (isManual) {
        setBusyAction(null);
      }
      autoCheckInFlightRef.current = false;
    }
  };

  // Poll every 2.5s (up to 2 minutes) and on refocus while waiting in NEEDS_CONTACT
  useEffect(() => {
    if ((step !== 'phone-signin' && step !== 'phone-signup') || !contactPrompt) return;

    const pollStartedAtMs = Date.now();
    const MAX_POLL_DURATION_MS = 2 * 60 * 1000;
    const POLL_INTERVAL_MS = 2500;
    const fallbackToken = pendingReg?.pendingRegistrationToken ?? null;

    const intervalId = window.setInterval(() => {
      if (Date.now() - pollStartedAtMs >= MAX_POLL_DURATION_MS) {
        window.clearInterval(intervalId);
        return;
      }
      if (document.visibilityState === 'hidden') return;
      void pollVerificationStatus(contactPrompt.formatted, fallbackToken, false);
    }, POLL_INTERVAL_MS);

    const handleReturnToApp = () => {
      if (document.visibilityState === 'hidden') return;
      void pollVerificationStatus(contactPrompt.formatted, fallbackToken, false);
    };

    window.addEventListener('focus', handleReturnToApp);
    document.addEventListener('visibilitychange', handleReturnToApp);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleReturnToApp);
      document.removeEventListener('visibilitychange', handleReturnToApp);
    };
  }, [step, contactPrompt, pendingReg?.pendingRegistrationToken]);

  const handleResendSignupCode = async () => {
    if (!pendingReg || busyAction || remainingSeconds > 0) return;
    setCodeError(null);
    setBotStartWarning(null);
    setBusyAction('send-code');
    const tgId = pendingReg.telegramUser.telegramId;
    try {
      const delivery = await sendTelegramSignupCode(pendingReg.pendingRegistrationToken, {
        phoneNumber: pendingReg.phoneNumber,
      });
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
      if (err instanceof TelegramAuthError && err.errorCode === 'BOT_NOT_STARTED') {
        setBotStartWarning({
          message: err.message || BOT_NOT_STARTED_MESSAGE,
          botUrl: isSafeTelegramBotUrl(err.botUrl) ? err.botUrl : TELEGRAM_BOT_VERIFY_URL,
        });
        return;
      }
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

    setBusyAction('verify-code');
    try {
      const verifyResult = await verifyTelegramSignupCode(
        pendingReg.pendingRegistrationToken,
        cleanCode,
      );
      if (verifyResult.mode === 'signin' && verifyResult.user && verifyResult.account) {
        const session = saveSessionFromUserRecord(verifyResult.account);
        onAuthenticated(session, verifyResult.user);
        return;
      }
      // Pre-fill Complete Profile from Telegram user after Sign-Up verification succeeds
      const liveTgUser = getTelegramMiniAppUser() ?? miniAppUser;
      const prefilledName = buildTelegramInitialDisplayName(liveTgUser);
      const prefilledPhoto = sanitizeAvatarPhotoUrl(liveTgUser?.photo_url);
      setFullName(prefilledName);
      setPhotoUrl(prefilledPhoto);
      setAgeInput('');
      setGender('Male');
      setCountry(resolveDefaultCountryNameForPhoneIso(selectedCountryIso));
      setProfileError(null);
      setPhotoError(null);
      setStep('complete-profile');
    } catch (err) {
      setCodeError(
        err instanceof Error ? err.message : SIGNUP_CODE_MISMATCH_MESSAGE,
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      const processed = await processAvatarUploadFile(file);
      setPhotoUrl(processed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCompleteProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingReg || busyAction) return;
    setProfileError(null);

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

    setBusyAction('profile');
    try {
      const created = await completeTelegramAccountCreation({
        pendingRegistrationToken: pendingReg.pendingRegistrationToken,
        phoneNumber: pendingReg.phoneNumber,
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
      setProfileError(
        err instanceof Error
          ? err.message
          : 'Unable to finish creating your account. Please try again.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackNavigation = () => {
    if (busyAction) return;
    setCountryPickerOpen(false);
    setCountrySearchQuery('');
    setBotStartWarning(null);
    setContactPrompt(null);
    setMismatchBotUrl(null);
    if (step === 'verify-code') {
      if (pendingReg?.pendingRegistrationToken) {
        void cancelTelegramRegistration(pendingReg.pendingRegistrationToken);
      }
      setPendingReg(null);
      setCodeError(null);
      setVerificationCodeInput('');
      setStep(verifyMode === 'signin' ? 'phone-signin' : 'phone-signup');
      return;
    }
    if (step === 'complete-profile') {
      if (pendingReg?.pendingRegistrationToken) {
        void cancelTelegramRegistration(pendingReg.pendingRegistrationToken);
      }
      setPendingReg(null);
      setCodeDeliveryInfo(null);
      setVerificationCodeInput('');
      setCodeError(null);
      setProfileError(null);
      setPhotoError(null);
      setStep('choice');
      return;
    }
    setPhoneError(null);
    setStep('choice');
  };

  const openBotVerifyLink = (rawUrl: string): boolean => {
    const safeUrl = isSafeTelegramBotUrl(rawUrl) ? rawUrl : TELEGRAM_BOT_VERIFY_URL;
    const webApp = getTelegramMiniAppWebApp();
    if (typeof webApp?.openTelegramLink === 'function') {
      try {
        webApp.openTelegramLink(safeUrl);
        return true;
      } catch {
        // Fall back to anchor navigation
      }
    }
    return false;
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
        aria-label="Buna Bolt Account"
        data-testid="onboarding-auth-modal"
        className={`relative w-full max-w-sm rounded-3xl bg-[#261409] border-2 border-[#f59e0b] p-5 shadow-2xl animate-modal-pop-in ${
          countryPickerOpen ? 'h-[min(86vh,560px)] flex flex-col overflow-hidden' : 'max-h-[92vh] overflow-y-auto'
        }`}
      >
        {countryPickerOpen && (step === 'phone-signin' || step === 'phone-signup') ? (
          /* Full-Card Searchable Country Dial-Code Overlay (230+ Countries, Ethiopia pinned first) */
          <div
            data-testid="auth-phone-country-overlay"
            className="flex flex-col h-full min-h-0 gap-3"
          >
            <div className="flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCloseCountryPicker}
                aria-label="Back to phone entry"
                data-testid="auth-phone-country-back-btn"
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#1a0d05] hover:bg-[#381d0e] border border-[#78350f] text-[#fde68a] flex items-center justify-center cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <h2 className="font-laser uppercase text-xl text-[#fde047] leading-none whitespace-nowrap">
                Select Country
              </h2>

              <div className="w-11 h-11 shrink-0" />
            </div>

            {/* Search Input */}
            <div className="relative shrink-0">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#fde68a]/55"
              />
              <input
                ref={searchInputRef}
                type="text"
                inputMode="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                data-testid="auth-phone-country-search"
                aria-label="Search country, ISO code, or dial code"
                placeholder="Search country, ISO, or +code"
                value={countrySearchQuery}
                onChange={(e) => setCountrySearchQuery(e.target.value)}
                className="w-full h-[46px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none pl-9 pr-11 text-sm font-semibold text-[#fff8eb] placeholder:text-[#fde68a]/40"
              />
              {countrySearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setCountrySearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  data-testid="auth-phone-country-search-clear"
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 min-w-[40px] min-h-[40px] rounded-lg text-[#fde68a]/65 hover:text-[#fde047] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Scrollable 230+ Country List */}
            <ul
              role="listbox"
              aria-label="Select country dial code"
              data-testid="auth-phone-country-list"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1 space-y-1"
            >
              {filteredCountries.length === 0 ? (
                <li
                  data-testid="auth-phone-country-empty"
                  className="py-10 px-4 text-center text-sm font-semibold text-[#fde68a]/65"
                >
                  No matching countries found
                </li>
              ) : (
                filteredCountries.map((tpl) => {
                  const isSelected = tpl.iso === selectedTemplate.iso;
                  return (
                    <li key={tpl.iso} role="option" aria-selected={isSelected}>
                      <button
                        type="button"
                        data-testid={`auth-phone-country-opt-${tpl.iso}`}
                        onClick={() => handleSelectCountryTemplate(tpl)}
                        className={`w-full min-h-[46px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#381d0e] border border-[#f59e0b]/70 text-[#fde047]'
                            : 'border border-transparent text-[#fef3c7] hover:bg-[#1a0d05]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span aria-hidden="true" className="text-lg leading-none shrink-0">
                            {tpl.flag}
                          </span>
                          <span className="text-sm font-semibold truncate">{tpl.name}</span>
                          <span className="text-[11px] font-medium text-[#fde68a]/45 uppercase shrink-0">
                            {tpl.iso}
                          </span>
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums text-[#fcd34d] shrink-0">
                          +{tpl.dialCode}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        ) : (
        <>
        {/* Header */}
        <div className="flex items-center justify-between gap-2 mb-4">
          {step !== 'choice' && miniAppUser ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleBackNavigation}
              aria-label="Back"
              data-testid="auth-back-btn"
              className="w-11 h-11 rounded-full bg-[#1a0d05] hover:bg-[#381d0e] border border-[#78350f] text-[#fde68a] flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-11 h-11" />
          )}

          <div className="flex items-center gap-1.5">
            <SiniSvgIcon className="w-6 h-6" />
            <span className="font-laser uppercase text-xl text-[#fde047] leading-none whitespace-nowrap">
              Buna Bolt
            </span>
          </div>

          <div className="w-11 h-11" />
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
          /* Clean First-Open Welcome Card — no Telegram identity preview or footer line */
          <div className="text-center pt-1 pb-2" data-testid="auth-step-choice">
            <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight mb-5">
              Welcome Runner
            </h2>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                disabled={isBusy}
                data-testid="auth-choice-signin-btn"
                onClick={() => handleOpenPhoneStep('signin')}
                className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 active:scale-[0.98] text-[#231208] font-laser uppercase text-lg leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center gap-2 cursor-pointer transition-transform duration-150"
              >
                <LogIn className="w-5 h-5" />
                Sign-In
              </button>

              <button
                type="button"
                disabled={isBusy}
                data-testid="auth-choice-signup-btn"
                onClick={() => handleOpenPhoneStep('signup')}
                className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-[#381d0e] hover:bg-[#4a2612] disabled:opacity-60 active:scale-[0.98] border-2 border-[#d97706] text-[#fef3c7] font-laser uppercase text-lg leading-none flex items-center justify-center gap-2 cursor-pointer transition-transform duration-150"
              >
                <UserPlus className="w-5 h-5" />
                Sign-Up
              </button>
            </div>
          </div>
        ) : step === 'phone-signin' || step === 'phone-signup' ? (
          /* Phone Number Entry Step with International Format Templates */
          <form
            data-testid={step === 'phone-signin' ? 'auth-step-phone-signin' : 'auth-step-phone-signup'}
            onSubmit={step === 'phone-signin' ? handlePhoneSignInSubmit : handlePhoneSignUpSubmit}
            className="flex flex-col gap-3.5"
            noValidate
          >
            <div className="text-center space-y-1">
              <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight">
                {step === 'phone-signin' ? 'Sign-In' : 'Sign-Up'}
              </h2>
              <p className="text-xs font-medium text-[#fde68a]/80">
                {step === 'phone-signin'
                  ? 'Enter your registered phone number to continue.'
                  : 'Enter your phone number to create your account.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="buna-phone-input"
                className="block text-xs font-bold text-[#fcd34d] mb-1.5"
              >
                Phone Number
              </label>

              <div className="relative flex items-stretch gap-2">
                {/* Compact Country Dial-Code Trigger (flag + dial code only; opens full-card overlay) */}
                <button
                  type="button"
                  disabled={isBusy}
                  data-testid="auth-phone-country-btn"
                  aria-haspopup="listbox"
                  aria-expanded={countryPickerOpen}
                  aria-label={`Selected country code ${selectedTemplate.name} +${selectedTemplate.dialCode}`}
                  onClick={handleOpenCountryPicker}
                  className={`shrink-0 h-[48px] px-2.5 rounded-xl bg-[#1a0d05] hover:bg-[#32190b] border ${
                    phoneError || botStartWarning
                      ? 'border-[#f87171]'
                      : 'border-[#78350f] focus:border-[#f59e0b]'
                  } focus:outline-none flex items-center gap-1.5 text-sm font-bold text-[#fff8eb] tabular-nums whitespace-nowrap cursor-pointer disabled:opacity-60`}
                >
                  <span aria-hidden="true" className="text-base leading-none">
                    {selectedTemplate.flag}
                  </span>
                  <span>+{selectedTemplate.dialCode}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#fde68a]/70" />
                </button>

                {/* Auto-Formatted Phone Input */}
                <input
                  ref={phoneInputRef}
                  id="buna-phone-input"
                  data-testid="auth-phone-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  aria-invalid={Boolean(phoneError || botStartWarning)}
                  placeholder={selectedTemplate.placeholder}
                  value={phoneDigitsDisplay}
                  onChange={handlePhoneInputChange}
                  disabled={isBusy}
                  className={`flex-1 min-w-0 h-[48px] rounded-xl bg-[#1a0d05] border ${
                    phoneError || botStartWarning
                      ? 'border-[#f87171] focus:border-[#f87171]'
                      : 'border-[#78350f] focus:border-[#f59e0b]'
                  } focus:outline-none px-3 font-mono text-base font-bold tracking-wide text-[#fff8eb] placeholder:text-[#fde68a]/30 tabular-nums`}
                />
              </div>

              <div className="mt-1.5 text-[11px] font-medium text-[#fde68a]/65 tabular-nums">
                Format: +{selectedTemplate.dialCode} {selectedTemplate.placeholder}
              </div>

              {botStartWarning && (
                <div
                  role="alert"
                  data-testid="auth-bot-not-started-warning"
                  className="mt-2 rounded-2xl bg-[#2a0e0e] border border-[#f87171]/85 p-3 space-y-2"
                >
                  <div className="flex items-start gap-2 text-xs font-bold text-[#f87171] leading-snug">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#f87171]" />
                    <span>{botStartWarning.message}</span>
                  </div>
                  <a
                    href={
                      isSafeTelegramBotUrl(botStartWarning.botUrl)
                        ? botStartWarning.botUrl
                        : TELEGRAM_BOT_VERIFY_URL
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="auth-start-bot-link"
                    onClick={(e) => {
                      if (openBotVerifyLink(botStartWarning.botUrl)) {
                        e.preventDefault();
                      }
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0088cc] hover:bg-[#009be6] active:scale-[0.98] text-white text-xs font-extrabold border border-[#7dd3fc]/70 flex items-center justify-center gap-1.5 cursor-pointer transition-transform"
                  >
                    <TelegramSvgIcon className="w-4 h-4 shrink-0" />
                    <span>Start @bunaboltgame</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>
              )}

              {contactPrompt && (
                <div
                  role="status"
                  data-testid="auth-request-contact-prompt"
                  className="mt-2 rounded-2xl bg-[#1a0d05] border border-[#f59e0b]/80 p-3 space-y-2"
                >
                  <div className="flex items-start gap-2 text-xs font-semibold text-[#fde68a] leading-snug">
                    <TelegramSvgIcon className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{contactPrompt.message}</span>
                  </div>
                  <div className="flex flex-col gap-2">
                    <a
                      href={
                        isSafeTelegramBotUrl(contactPrompt.botUrl)
                          ? contactPrompt.botUrl
                          : TELEGRAM_BOT_VERIFY_URL
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="auth-open-bot-contact-link"
                      onClick={(e) => {
                        if (openBotVerifyLink(contactPrompt.botUrl)) {
                          e.preventDefault();
                        }
                      }}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0088cc] hover:bg-[#009be6] active:scale-[0.98] text-white text-xs font-extrabold border border-[#7dd3fc]/70 flex items-center justify-center gap-1.5 cursor-pointer transition-transform"
                    >
                      <TelegramSvgIcon className="w-4 h-4 shrink-0" />
                      <span>Open Bot</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                    <button
                      type="button"
                      disabled={isBusy}
                      data-testid="auth-check-verification-btn"
                      onClick={() =>
                        void pollVerificationStatus(
                          contactPrompt.formatted,
                          pendingReg?.pendingRegistrationToken ?? null,
                          true,
                        )
                      }
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#381d0e] hover:bg-[#4a2612] disabled:opacity-60 border border-[#d97706]/70 text-xs font-bold text-[#fde047] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {busyAction === 'signup' || busyAction === 'signin' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Checking...
                        </>
                      ) : (
                        'I Shared It — Check Now'
                      )}
                    </button>
                  </div>
                </div>
              )}

              {phoneError && (
                <div role="alert" data-testid="auth-phone-error" className="mt-1.5 space-y-2">
                  <p className="flex items-start gap-1.5 text-xs font-bold text-[#f87171] leading-snug">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{phoneError}</span>
                  </p>
                  {mismatchBotUrl && (
                    <a
                      href={
                        isSafeTelegramBotUrl(mismatchBotUrl)
                          ? mismatchBotUrl
                          : TELEGRAM_BOT_VERIFY_URL
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="auth-mismatch-open-bot-link"
                      onClick={(e) => {
                        if (openBotVerifyLink(mismatchBotUrl)) {
                          e.preventDefault();
                        }
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#0088cc] hover:bg-[#009be6] active:scale-[0.98] text-white text-xs font-extrabold border border-[#7dd3fc]/70 flex items-center justify-center gap-1.5 cursor-pointer transition-transform"
                    >
                      <TelegramSvgIcon className="w-4 h-4 shrink-0" />
                      <span>Open Bot</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  )}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isBusy}
              data-testid="auth-phone-submit-btn"
              className="w-full min-h-[48px] mt-1 py-3 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 active:scale-[0.98] text-[#231208] font-laser uppercase text-base leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center gap-2 cursor-pointer transition-transform duration-150"
            >
              {busyAction === 'signin' || busyAction === 'signup' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Checking...
                </>
              ) : (
                'Continue'
              )}
            </button>

            <button
              type="button"
              disabled={isBusy}
              data-testid="auth-phone-back-btn"
              onClick={handleBackNavigation}
              className="w-full min-h-[44px] py-2 px-4 rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] disabled:opacity-60 border border-[#78350f] text-xs font-bold text-[#fde68a] cursor-pointer transition-colors"
            >
              Back
            </button>
          </form>
        ) : step === 'verify-code' ? (
          /* Sign-Up Step 2 (Verify First): 6-Digit Verification Code */
          <form
            data-testid="auth-step-verify-code"
            onSubmit={handleVerifySignupCode}
            className="flex flex-col gap-3"
          >
            <div className="text-center space-y-1">
              <div className="mx-auto w-11 h-11 rounded-2xl bg-[#1a0d05] border border-[#f59e0b]/60 flex items-center justify-center">
                <TelegramSvgIcon className="w-6 h-6" />
              </div>
              <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight">
                Verify Code
              </h2>
              <p className="text-xs font-medium text-[#fde68a]/85 leading-relaxed">
                {codeDeliveryInfo?.delivered
                  ? 'Enter the 6-digit verification code sent to your Buna Bolt Telegram bot inbox.'
                  : verifyMode === 'signin'
                    ? 'Enter your 6-digit verification code to sign in.'
                    : 'Enter your 6-digit verification code to continue to profile setup.'}
              </p>
              {verifiedPhoneFormatted && (
                <p className="text-[11px] font-semibold text-[#fcd34d]/90 tabular-nums">
                  {verifiedPhoneFormatted}
                </p>
              )}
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
              {botStartWarning && (
                <div
                  role="alert"
                  data-testid="auth-verify-bot-not-started-warning"
                  className="mt-2 rounded-2xl bg-[#2a0e0e] border border-[#f87171]/85 p-3 space-y-2"
                >
                  <div className="flex items-start gap-2 text-xs font-bold text-[#f87171] leading-snug">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#f87171]" />
                    <span>{botStartWarning.message}</span>
                  </div>
                  <a
                    href={
                      isSafeTelegramBotUrl(botStartWarning.botUrl)
                        ? botStartWarning.botUrl
                        : TELEGRAM_BOT_VERIFY_URL
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="auth-verify-start-bot-link"
                    onClick={(e) => {
                      if (openBotVerifyLink(botStartWarning.botUrl)) {
                        e.preventDefault();
                      }
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0088cc] hover:bg-[#009be6] active:scale-[0.98] text-white text-xs font-extrabold border border-[#7dd3fc]/70 flex items-center justify-center gap-1.5 cursor-pointer transition-transform"
                  >
                    <TelegramSvgIcon className="w-4 h-4 shrink-0" />
                    <span>Start @bunaboltgame</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>
              )}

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
                'Verify & Continue'
              )}
            </button>

            <button
              type="button"
              disabled={isBusy || remainingSeconds > 0}
              data-testid="auth-resend-code-btn"
              onClick={() => void handleResendSignupCode()}
              className="w-full min-h-[44px] py-2 rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] disabled:opacity-60 disabled:cursor-not-allowed border border-[#78350f] text-xs font-bold text-[#fde68a] tabular-nums cursor-pointer"
            >
              {busyAction === 'send-code'
                ? 'Sending...'
                : remainingSeconds > 0
                  ? `Resend 6-Digit Code (${remainingSeconds}s)`
                  : 'Resend 6-Digit Code'}
            </button>
          </form>
        ) : (
          /* Sign-Up Step 3: Complete Profile (Name, Photo, Age, Country, Gender) */
          <form
            data-testid="auth-step-complete-profile"
            onSubmit={handleCompleteProfileSubmit}
            className="flex flex-col gap-3"
          >
            <div className="text-center space-y-1">
              <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#4ade80] tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {verifiedPhoneFormatted
                    ? `Verified · ${verifiedPhoneFormatted}`
                    : 'Phone Verified'}
                </span>
              </div>
              <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight">
                Complete Profile
              </h2>
            </div>

            {/* Photo (Telegram pre-fill or empty outline, upload + expanded avatars always visible) */}
            <div className="rounded-2xl bg-[#1a0d05] border border-[#78350f] p-3">
              <div className="flex items-start gap-3">
                <div className="relative w-14 h-14 rounded-full bg-[#381d0e] border-2 border-[#f59e0b] overflow-hidden shrink-0 flex items-center justify-center">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt="Profile avatar preview"
                      referrerPolicy="no-referrer"
                      onError={() => setPhotoUrl(null)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-6 h-6 text-[#fde68a]/50" />
                  )}
                  {photoUrl && (
                    <button
                      type="button"
                      aria-label="Remove photo"
                      data-testid="auth-profile-remove-photo-btn"
                      onClick={() => setPhotoUrl(null)}
                      className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#7f1d1d] border border-[#f87171] text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-bold text-[#fcd34d] mb-1.5">
                    Photo <span className="text-[#fde68a]/50 font-medium">(optional)</span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      data-testid="auth-profile-upload-photo-btn"
                      onClick={() => fileInputRef.current?.click()}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#381d0e] hover:bg-[#4a2612] border border-[#d97706]/60 text-[11px] font-bold text-[#fef3c7] cursor-pointer disabled:opacity-60"
                    >
                      {uploadingPhoto ? 'Loading...' : 'Upload'}
                    </button>
                    <div
                      role="group"
                      aria-label="Suggested avatars"
                      data-testid="auth-profile-avatar-list"
                      className="flex items-center gap-1.5 overflow-x-auto py-0.5 min-w-0 flex-1"
                    >
                      {PRESET_AVATARS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.label}
                          aria-label={`Choose ${preset.label} avatar`}
                          data-testid={`auth-avatar-${preset.id}`}
                          onClick={() => {
                            setPhotoUrl(preset.dataUrl);
                            setPhotoError(null);
                          }}
                          className={`w-8 h-8 shrink-0 rounded-full overflow-hidden border-2 cursor-pointer transition-transform hover:scale-105 ${
                            photoUrl === preset.dataUrl ? 'border-[#fde047] scale-105' : 'border-[#78350f]'
                          }`}
                        >
                          <img src={preset.dataUrl} alt={preset.label} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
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
                className="block text-[11px] font-bold text-[#fcd34d] mb-1"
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
                className="w-full min-h-[44px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-3 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35"
              />
            </div>

            {/* Age & Country */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="buna-profile-age"
                  className="block text-[11px] font-bold text-[#fcd34d] mb-1"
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
                  className="w-full min-h-[44px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-3 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35 tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="buna-profile-country"
                  className="block text-[11px] font-bold text-[#fcd34d] mb-1"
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
                  className="w-full min-h-[44px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-2 text-xs font-bold text-[#fff8eb] cursor-pointer"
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
                className="block text-[11px] font-bold text-[#fcd34d] mb-1"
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
                className="w-full min-h-[44px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-3 text-sm font-bold text-[#fff8eb] cursor-pointer"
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
              {busyAction === 'profile' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating Account...
                </>
              ) : (
                'CREATE ACCOUNT'
              )}
            </button>
          </form>
        )}
        </>
        )}
      </div>
    </div>
  );
}
