import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { LANGUAGE_OPTIONS, type LanguageCode } from '../game/i18n';
import { LanguageFlagDropdown } from './LanguageFlagDropdown';
import type { PlayerProfile, ProfileImageMode } from '../game/types';
import {
  DEFAULT_PHONE_COUNTRY_ISO,
  formatSubscriberDigits,
  getPhoneCountryTemplate,
  hydratePhoneFieldFromE164,
  normalizeToE164Phone,
  PHONE_AUTH_ERRORS,
  type PhoneCountryTemplate,
} from '../services/phoneFormat';
import {
  buildTelegramInitialDisplayName,
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY_NAME,
  GENDER_OPTIONS,
  normalizeAuthUsername,
  ONBOARDING_MAX_AGE,
  ONBOARDING_MIN_AGE,
  PRESET_AVATARS,
  resolveInGameAvatar,
  validateOnboardingAge,
  validateStrictAuthPassword,
  validateStrictAuthUsername,
  type OnboardingGender,
} from '../services/profileHelpers';
import { validateAvatarImageFile } from '../services/avatarUpload';
import {
  checkAuthAvailability,
  checkPhoneRegistered,
  getTelegramMiniAppUser,
  setMiniAppSignedOutThisSession,
  signInWithUsernamePassword,
  signUpWithCredentials,
  TelegramAuthError,
  updateTelegramAccountProfile,
  type TelegramUser,
} from '../services/telegramAuth';
import {
  sanitizeAccountDisplayName,
  saveSessionFromUserRecord,
  updateLocalUserProfileAndSession,
  type BunaBoltSessionRecord,
  type BunaBoltUserRecord,
} from '../services/userStore';
import { SiniSvgIcon } from './BunaIcons';
import {
  CountryDialCodeOverlay,
  InternationalPhoneField,
  type PhoneAvailabilityState,
} from './InternationalPhoneField';
import { useLanguage } from './LanguageContext';
import { PasswordRuleChecklist } from './PasswordRuleChecklist';
import { AvatarCropModal } from './AvatarCropModal';

type AuthStep = 'auth' | 'complete-profile' | 'forgot-password';
type AuthTab = 'signin' | 'signup';

interface OnboardingAuthModalProps {
  onAuthenticated: (
    session: BunaBoltSessionRecord,
    telegramUser: TelegramUser,
    hydratedProfile?: PlayerProfile,
    options?: { isReturningSignIn?: boolean },
  ) => void;
}

function resolveDefaultCountryNameForPhoneIso(iso: string): string {
  const match = COUNTRY_OPTIONS.find((opt) => opt.code === iso);
  return match ? match.name : DEFAULT_COUNTRY_NAME;
}

export function OnboardingAuthModal({ onAuthenticated }: OnboardingAuthModalProps) {
  const { language, languageMeta, t, setLanguage } = useLanguage();
  // Kept strictly in background for internal telegramId linking & verification DM routing.
  // Never rendered on the pre-auth welcome card.
  const miniAppUser = useMemo(() => getTelegramMiniAppUser(), []);
  const [step, setStep] = useState<AuthStep>('auth');
  const [activeTab, setActiveTab] = useState<AuthTab>('signin');
  const [busyAction, setBusyAction] = useState<'signin' | 'signup' | 'profile' | null>(null);
  const languageChangedInModalRef = useRef(false);

  // Username / Phone + Password Sign-In state
  const [signInMode, setSignInMode] = useState<'username' | 'phone'>('username');
  const [signInUsername, setSignInUsername] = useState('');
  const [signInPhoneCountryIso, setSignInPhoneCountryIso] = useState<string>(DEFAULT_PHONE_COUNTRY_ISO);
  const [signInPhoneDigits, setSignInPhoneDigits] = useState('');
  const [signInPhoneError, setSignInPhoneError] = useState<string | null>(null);
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const failedAttemptsByUsernameRef = useRef<Record<string, number>>({});
  const [forgotGlowActive, setForgotGlowActive] = useState(false);
  const [forgotGlowPulse, setForgotGlowPulse] = useState(0);
  const forgotGlowTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (forgotGlowTimerRef.current !== null) {
        window.clearTimeout(forgotGlowTimerRef.current);
      }
    };
  }, []);

  // Sign-Up mandatory Username + Phone Number + Password state
  const [signUpUsername, setSignUpUsername] = useState('');
  const [signUpUsernameError, setSignUpUsernameError] = useState<string | null>(null);
  const [signUpUsernameAvail, setSignUpUsernameAvail] =
    useState<PhoneAvailabilityState>('idle');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [signUpPasswordError, setSignUpPasswordError] = useState<string | null>(null);
  const [signUpGeneralError, setSignUpGeneralError] = useState<string | null>(null);
  const [signUpSubmitAttempted, setSignUpSubmitAttempted] = useState(false);

  // Shared 230+ Country Overlay target across Sign-In & Sign-Up
  const [countryPickerTarget, setCountryPickerTarget] = useState<'signin' | 'signup' | null>(null);

  // International phone entry state (Sign-Up)
  const [selectedCountryIso, setSelectedCountryIso] = useState<string>(DEFAULT_PHONE_COUNTRY_ISO);
  const [phoneDigitsDisplay, setPhoneDigitsDisplay] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phoneAvail, setPhoneAvail] = useState<PhoneAvailabilityState>('idle');
  const signInPhoneInputRef = useRef<HTMLInputElement | null>(null);
  const signUpUsernameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const signUpPasswordInputRef = useRef<HTMLInputElement | null>(null);
  const signUpUsernameReqIdRef = useRef(0);
  const signUpPhoneReqIdRef = useRef(0);

  // Created account & Profile Adjusting fields
  const [createdAccount, setCreatedAccount] = useState<{
    user: TelegramUser;
    account: BunaBoltUserRecord;
    session: BunaBoltSessionRecord;
  } | null>(null);
  const [fullName, setFullName] = useState('');
  const [profileUsername, setProfileUsername] = useState('');
  const [profilePhoneCountryIso, setProfilePhoneCountryIso] =
    useState<string>(DEFAULT_PHONE_COUNTRY_ISO);
  const [profilePhoneDigits, setProfilePhoneDigits] = useState('');
  const [profileImageMode, setProfileImageMode] = useState<ProfileImageMode>('preset');
  const [avatarId, setAvatarId] = useState<string | null>(null);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(null);
  const [avatarUpdatedAt, setAvatarUpdatedAt] = useState<number | undefined>(undefined);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const authAvatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const [ageInput, setAgeInput] = useState('');
  const [gender, setGender] = useState<OnboardingGender>('Male');
  const [country, setCountry] = useState<string>(DEFAULT_COUNTRY_NAME);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const signInPhoneTemplate = useMemo(
    () => getPhoneCountryTemplate(signInPhoneCountryIso),
    [signInPhoneCountryIso],
  );
  const selectedTemplate = useMemo(
    () => getPhoneCountryTemplate(selectedCountryIso),
    [selectedCountryIso],
  );
  const profilePhoneTemplate = useMemo(
    () => getPhoneCountryTemplate(profilePhoneCountryIso),
    [profilePhoneCountryIso],
  );

  const handleLanguageChange = (nextLang: LanguageCode) => {
    languageChangedInModalRef.current = true;
    setLanguage(nextLang);
  };

  const handleSelectTab = (tab: AuthTab) => {
    if (busyAction) return;
    setActiveTab(tab);
    setSignInError(null);
    setSignUpUsernameError(null);
    setPhoneError(null);
    setSignUpPasswordError(null);
    setSignUpGeneralError(null);
    setCountryPickerTarget(null);
    if (tab === 'signup') {
      window.setTimeout(() => signUpUsernameInputRef.current?.focus(), 60);
    }
  };

  const focusPhoneInputForTarget = (target: 'signin' | 'signup' | null) => {
    window.setTimeout(() => {
      if (target === 'signin') signInPhoneInputRef.current?.focus();
      else if (target === 'signup') phoneInputRef.current?.focus();
    }, 30);
  };

  const handleOpenCountryPicker = (target: 'signin' | 'signup') => {
    if (busyAction) return;
    setCountryPickerTarget(target);
  };

  const handleCloseCountryPicker = () => {
    const returningTo = countryPickerTarget;
    setCountryPickerTarget(null);
    focusPhoneInputForTarget(returningTo);
  };

  const handleSelectCountryTemplate = (tpl: PhoneCountryTemplate) => {
    const activeTarget = countryPickerTarget;
    if (activeTarget === 'signin') {
      setSignInPhoneCountryIso(tpl.iso);
      setSignInPhoneDigits((prev) => formatSubscriberDigits(prev, tpl));
      setSignInPhoneError(null);
      setSignInError(null);
    } else if (activeTarget === 'signup') {
      setSelectedCountryIso(tpl.iso);
      setPhoneDigitsDisplay((prev) => formatSubscriberDigits(prev, tpl));
      setPhoneError(null);
      setPhoneAvail('idle');
      setSignUpGeneralError(null);
      signUpPhoneReqIdRef.current += 1;
    }
    setCountryPickerTarget(null);
    focusPhoneInputForTarget(activeTarget);
  };

  const handlePhoneInputChange = (formatted: string) => {
    setPhoneDigitsDisplay(formatted);
    signUpPhoneReqIdRef.current += 1;
    setPhoneAvail('idle');
    if (phoneError) setPhoneError(null);
    if (signUpGeneralError) setSignUpGeneralError(null);
  };

  const handleSignUpUsernameBlur = async () => {
    const check = validateStrictAuthUsername(signUpUsername);
    if (!check.valid) {
      setSignUpUsernameAvail('idle');
      if (signUpUsername.trim().length > 0 || signUpSubmitAttempted) {
        setSignUpUsernameError(check.error);
      }
      return;
    }

    const reqId = ++signUpUsernameReqIdRef.current;
    setSignUpUsernameAvail('checking');
    setSignUpUsernameError(null);
    try {
      const result = await checkAuthAvailability({ username: check.username });
      if (reqId !== signUpUsernameReqIdRef.current) return;
      if (result.username && !result.username.available) {
        setSignUpUsernameAvail('taken');
        setSignUpUsernameError(
          result.username.error || 'This username is already taken. Please choose another one.',
        );
      } else if (result.username?.available) {
        setSignUpUsernameAvail('available');
        setSignUpUsernameError(null);
      } else {
        setSignUpUsernameAvail('idle');
      }
    } catch {
      if (reqId !== signUpUsernameReqIdRef.current) return;
      setSignUpUsernameAvail('idle');
    }
  };

  const handleSignUpPhoneBlur = async () => {
    if (!phoneDigitsDisplay.trim()) {
      setPhoneAvail('idle');
      if (signUpSubmitAttempted) {
        setPhoneError(PHONE_AUTH_ERRORS.REQUIRED);
      }
      return;
    }
    const parsed = normalizeToE164Phone(phoneDigitsDisplay, selectedTemplate);
    if (!parsed.ok) {
      setPhoneAvail('idle');
      setPhoneError(parsed.error);
      return;
    }

    const reqId = ++signUpPhoneReqIdRef.current;
    setPhoneAvail('checking');
    setPhoneError(null);
    try {
      const result = await checkAuthAvailability({
        phoneNumber: parsed.e164,
        countryDialCode: `+${selectedTemplate.dialCode}`,
      });
      if (reqId !== signUpPhoneReqIdRef.current) return;
      if (result.phone && !result.phone.available) {
        setPhoneAvail('taken');
        setPhoneError(result.phone.error || PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT);
      } else if (result.phone?.available) {
        setPhoneAvail('available');
        setPhoneError(null);
      } else {
        setPhoneAvail('idle');
      }
    } catch {
      if (reqId !== signUpPhoneReqIdRef.current) return;
      setPhoneAvail('idle');
    }
  };

  const handleSignUpPasswordBlur = () => {
    if (!signUpPassword && !signUpSubmitAttempted) return;
    const pwCheck = validateStrictAuthPassword(signUpPassword);
    if (!pwCheck.valid) {
      setSignUpPasswordError(pwCheck.error);
    } else {
      setSignUpPasswordError(null);
    }
  };

  const signInUsernameValidation = useMemo(() => {
    if (!signInUsername.trim()) return { valid: true as const };
    return validateStrictAuthUsername(signInUsername);
  }, [signInUsername]);

  const signUpUsernameFormatCheck = useMemo(
    () => validateStrictAuthUsername(signUpUsername),
    [signUpUsername],
  );
  const signUpPhoneFormatCheck = useMemo(
    () => normalizeToE164Phone(phoneDigitsDisplay, selectedTemplate),
    [phoneDigitsDisplay, selectedTemplate],
  );
  const signUpPasswordFormatCheck = useMemo(
    () => validateStrictAuthPassword(signUpPassword),
    [signUpPassword],
  );
  const isSignUpBlocked =
    signUpUsernameAvail === 'taken' ||
    phoneAvail === 'taken' ||
    (signUpSubmitAttempted &&
      (!signUpUsernameFormatCheck.valid ||
        !signUpPhoneFormatCheck.ok ||
        !signUpPasswordFormatCheck.valid ||
        Boolean(signUpUsernameError) ||
        Boolean(phoneError) ||
        Boolean(signUpPasswordError)));

  const profileUsernameValidation = useMemo(() => {
    return validateStrictAuthUsername(profileUsername);
  }, [profileUsername]);

  const handlePasswordSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setSignInError(null);
    setSignInPhoneError(null);

    let attemptKey = '';
    let signInPayload: { username?: string; phoneNumber?: string; countryDialCode?: string; password: string };

    if (signInMode === 'phone') {
      if (!signInPhoneDigits.trim()) {
        setSignInPhoneError(PHONE_AUTH_ERRORS.REQUIRED);
        setSignInError(PHONE_AUTH_ERRORS.REQUIRED);
        signInPhoneInputRef.current?.focus();
        return;
      }
      const parsedPhone = normalizeToE164Phone(signInPhoneDigits, signInPhoneTemplate);
      if (!parsedPhone.ok) {
        setSignInPhoneError(parsedPhone.error);
        setSignInError(parsedPhone.error);
        signInPhoneInputRef.current?.focus();
        return;
      }
      if (!signInPassword) {
        setSignInError('Please enter your password.');
        return;
      }
      setBusyAction('signin');
      const phoneStatus = await checkPhoneRegistered({
        phoneNumber: parsedPhone.e164,
        countryDialCode: `+${signInPhoneTemplate.dialCode}`,
      }).catch(() => null);
      if (phoneStatus && !phoneStatus.registered) {
        setBusyAction(null);
        const msg =
          phoneStatus.error ||
          'This phone number is not registered. Please Sign-Up to create an account.';
        setSignInPhoneError(msg);
        setSignInError(msg);
        return;
      }
      attemptKey = parsedPhone.e164;
      signInPayload = {
        phoneNumber: parsedPhone.e164,
        countryDialCode: `+${signInPhoneTemplate.dialCode}`,
        password: signInPassword,
      };
    } else {
      const usernameCheck = validateStrictAuthUsername(signInUsername);
      if (!usernameCheck.valid) {
        setSignInError(usernameCheck.error);
        return;
      }
      if (!signInPassword) {
        setSignInError('Please enter your password.');
        return;
      }
      attemptKey = usernameCheck.username;
      signInPayload = {
        username: usernameCheck.username,
        password: signInPassword,
      };
      setBusyAction('signin');
    }

    setMiniAppSignedOutThisSession(false);
    try {
      const result = await signInWithUsernamePassword(signInPayload);
      if (
        !languageChangedInModalRef.current &&
        result.account.language &&
        LANGUAGE_OPTIONS.some((opt) => opt.code === result.account.language)
      ) {
        setLanguage(result.account.language as LanguageCode);
      }
      const session = saveSessionFromUserRecord(result.account);
      delete failedAttemptsByUsernameRef.current[attemptKey];
      if (forgotGlowTimerRef.current !== null) {
        window.clearTimeout(forgotGlowTimerRef.current);
        forgotGlowTimerRef.current = null;
      }
      setForgotGlowActive(false);
      onAuthenticated(session, result.user, result.profile, { isReturningSignIn: true });
    } catch (err) {
      const code = err instanceof TelegramAuthError ? err.errorCode : undefined;
      if (code === 'PHONE_NOT_REGISTERED') {
        const msg =
          err instanceof Error
            ? err.message
            : 'This phone number is not registered. Please Sign-Up to create an account.';
        setSignInPhoneError(msg);
        setSignInError(msg);
      } else if (code === 'INVALID_CREDENTIALS') {
        setSignInError(t.authWrongPassword);
        const nextAttempts = (failedAttemptsByUsernameRef.current[attemptKey] ?? 0) + 1;
        failedAttemptsByUsernameRef.current[attemptKey] = nextAttempts;
        if (nextAttempts >= 3) {
          if (forgotGlowTimerRef.current !== null) {
            window.clearTimeout(forgotGlowTimerRef.current);
          }
          setForgotGlowPulse((p) => p + 1);
          setForgotGlowActive(true);
          forgotGlowTimerRef.current = window.setTimeout(() => {
            setForgotGlowActive(false);
            forgotGlowTimerRef.current = null;
          }, 1000);
        }
      } else {
        setSignInError(err instanceof Error ? err.message : t.authWrongPassword);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenForgotPassword = () => {
    if (busyAction) return;
    setCountryPickerTarget(null);
    setStep('forgot-password');
  };

  const handleDirectSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setMiniAppSignedOutThisSession(false);
    setSignUpSubmitAttempted(true);
    setSignUpGeneralError(null);
    setProfileError(null);
    setPhotoError(null);

    const usernameCheck = validateStrictAuthUsername(signUpUsername);
    const nextUsernameErr = !usernameCheck.valid
      ? usernameCheck.error
      : signUpUsernameAvail === 'taken'
        ? signUpUsernameError || 'This username is already taken. Please choose another one.'
        : null;

    const hasPhoneDigits = phoneDigitsDisplay.trim().length > 0;
    const parsedPhone = normalizeToE164Phone(phoneDigitsDisplay, selectedTemplate);
    const nextPhoneErr = !hasPhoneDigits
      ? PHONE_AUTH_ERRORS.REQUIRED
      : !parsedPhone.ok
        ? parsedPhone.error
        : phoneAvail === 'taken'
          ? phoneError || PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT
          : null;

    const pwCheck = validateStrictAuthPassword(signUpPassword);
    const nextPasswordErr = !pwCheck.valid ? pwCheck.error : null;

    setSignUpUsernameError(nextUsernameErr);
    setPhoneError(nextPhoneErr);
    setSignUpPasswordError(nextPasswordErr);

    if (nextUsernameErr || nextPhoneErr || nextPasswordErr || !usernameCheck.valid || !parsedPhone.ok || !pwCheck.valid) {
      if (nextUsernameErr) {
        signUpUsernameInputRef.current?.focus();
      } else if (nextPhoneErr) {
        phoneInputRef.current?.focus();
      } else if (nextPasswordErr) {
        signUpPasswordInputRef.current?.focus();
      }
      return;
    }

    const liveTgUser = getTelegramMiniAppUser() ?? miniAppUser;
    const prefilledName = buildTelegramInitialDisplayName(liveTgUser);

    setBusyAction('signup');
    try {
      const created = await signUpWithCredentials({
        username: usernameCheck.username,
        phoneNumber: parsedPhone.e164,
        countryDialCode: `+${selectedTemplate.dialCode}`,
        password: pwCheck.password,
        ...(prefilledName ? { displayName: prefilledName } : {}),
        language,
        photoUrl: null,
      });

      const session = saveSessionFromUserRecord(created.account);
      const hydratedPhone = hydratePhoneFieldFromE164(
        created.account.phoneNumber ?? parsedPhone.e164,
        selectedCountryIso,
      );
      setCreatedAccount({
        user: created.user,
        account: created.account,
        session,
      });
      setProfilePhoneCountryIso(hydratedPhone.iso);
      setProfilePhoneDigits(hydratedPhone.digitsDisplay);
      setFullName(prefilledName || created.account.displayName || '');
      const initialAvatar = resolveInGameAvatar({
        profileImageMode: created.account.profileImageMode,
        avatarId: created.account.avatarId,
        customAvatarUrl: created.account.customAvatarUrl,
        photoUrl: created.account.photoUrl,
      });
      setProfileImageMode(initialAvatar.profileImageMode);
      setAvatarId(initialAvatar.avatarId);
      setCustomAvatarUrl(initialAvatar.customAvatarUrl);
      setAvatarUpdatedAt(created.account.avatarUpdatedAt);
      setPhotoUrl(initialAvatar.displayUrl);
      setProfileUsername(created.account.username ?? usernameCheck.username);
      setAgeInput('');
      setGender('Male');
      setCountry(resolveDefaultCountryNameForPhoneIso(selectedCountryIso));
      setProfileError(null);
      setPhotoError(null);
      setStep('complete-profile');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to create your account. Please try again.';
      const code = err instanceof TelegramAuthError ? err.errorCode : undefined;
      if (code === 'USERNAME_REQUIRED' || code === 'USERNAME_INVALID' || code === 'USERNAME_TAKEN') {
        setSignUpUsernameError(msg);
        if (code === 'USERNAME_TAKEN') setSignUpUsernameAvail('taken');
        signUpUsernameInputRef.current?.focus();
      } else if (code === 'PHONE_REQUIRED' || code === 'PHONE_INVALID' || code === 'PHONE_TAKEN') {
        setPhoneError(msg);
        if (code === 'PHONE_TAKEN') setPhoneAvail('taken');
        phoneInputRef.current?.focus();
      } else if (code === 'PASSWORD_REQUIRED' || code === 'WEAK_PASSWORD') {
        setSignUpPasswordError(msg);
        signUpPasswordInputRef.current?.focus();
      } else {
        setSignUpGeneralError(msg);
      }
    } finally {
      setBusyAction(null);
    }
  };


  const handleCompleteProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdAccount || busyAction) return;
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

    const resolvedAvatar = resolveInGameAvatar({
      profileImageMode,
      avatarId,
      customAvatarUrl,
      photoUrl,
    });
    const nextAvatarUpdatedAt =
      avatarUpdatedAt ?? (resolvedAvatar.displayUrl ? Date.now() : undefined);

    setBusyAction('profile');
    try {
      const serverResult = await updateTelegramAccountProfile({
        name: cleanName,
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        ...(nextAvatarUpdatedAt ? { avatarUpdatedAt: nextAvatarUpdatedAt } : {}),
        photoUrl: resolvedAvatar.displayUrl,
        age: ageCheck.age,
        gender,
        country,
        language,
      });

      if (serverResult) {
        const session = saveSessionFromUserRecord(serverResult.account);
        onAuthenticated(session, serverResult.user);
        return;
      }

      const fallbackLocal = updateLocalUserProfileAndSession({
        telegramId: createdAccount.account.telegramId,
        uid: createdAccount.account.uid,
        name: cleanName,
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        ...(nextAvatarUpdatedAt ? { avatarUpdatedAt: nextAvatarUpdatedAt } : {}),
        photoUrl: resolvedAvatar.displayUrl,
        age: ageCheck.age,
        gender,
        country,
        language,
        hasPassword: createdAccount.account.hasPassword ?? true,
      });
      onAuthenticated(fallbackLocal.session, {
        ...createdAccount.user,
        displayName: fallbackLocal.account.displayName,
        username: fallbackLocal.account.username,
        profileImageMode: fallbackLocal.account.profileImageMode,
        avatarId: fallbackLocal.account.avatarId ?? null,
        customAvatarUrl: fallbackLocal.account.customAvatarUrl ?? null,
        ...(fallbackLocal.account.avatarUpdatedAt
          ? { avatarUpdatedAt: fallbackLocal.account.avatarUpdatedAt }
          : {}),
        photoUrl: fallbackLocal.account.photoUrl,
        ...(fallbackLocal.account.phoneNumber
          ? { phoneNumber: fallbackLocal.account.phoneNumber }
          : {}),
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to finish updating your profile. Please try again.';
      setProfileError(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackNavigation = () => {
    if (busyAction) return;
    setCountryPickerTarget(null);
    if (step === 'forgot-password') {
      setActiveTab('signin');
      setStep('auth');
      return;
    }
    setPhoneError(null);
    setSignInError(null);
    setSignUpGeneralError(null);
    setStep('auth');
  };

  const isBusy = busyAction !== null;
  const activeOverlayIso =
    countryPickerTarget === 'signin' ? signInPhoneCountryIso : selectedCountryIso;
  const activeOverlayTestIdPrefix =
    countryPickerTarget === 'signin' ? 'auth-signin-phone-country' : 'auth-phone-country';

  return (
    <div
      data-testid="onboarding-auth-backdrop"
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-3.5 animate-modal-backdrop-in"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buna Bolt Account"
        dir={languageMeta.dir}
        data-testid="onboarding-auth-modal"
        className={`relative w-full max-w-sm rounded-3xl bg-[#261409] border-2 border-[#f59e0b] p-4 sm:p-5 shadow-2xl animate-modal-pop-in ${
          countryPickerTarget ? 'h-[min(86vh,560px)] flex flex-col overflow-hidden' : 'max-h-[92vh] overflow-y-auto'
        }`}
      >
        {countryPickerTarget ? (
          <CountryDialCodeOverlay
            selectedIso={activeOverlayIso}
            onSelectTemplate={handleSelectCountryTemplate}
            onClose={handleCloseCountryPicker}
            testIdPrefix={activeOverlayTestIdPrefix}
          />
        ) : (
          <>
            {/* Top Header: Flush-Left Brand Block and Flush-Right Compact Language Selector */}
            <div
              data-testid="auth-modal-header"
              className="flex items-center justify-between gap-2 w-full mb-3.5 leading-none"
            >
              <div
                data-testid="auth-brand-block"
                className="flex items-center gap-1.5 shrink-0 leading-none"
              >
                <SiniSvgIcon className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
                <span className="font-laser uppercase text-[18px] sm:text-[20px] font-bold tracking-[0.02em] text-[#FFD369] leading-none whitespace-nowrap shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]">
                  BUNA BOLT
                </span>
              </div>

              <LanguageFlagDropdown
                id="buna-auth-language"
                testId="auth-language-select"
                ariaLabel={t.languageLabel}
                disabled={isBusy}
                value={language}
                onChange={(code) => handleLanguageChange(code)}
                variant="compact"
                placement="bottom"
              />
            </div>

            {step === 'auth' ? (
              <div className="flex flex-col gap-3.5" data-testid="auth-step-main">
                {/* Switchable SIGN-IN / SIGN-UP Mode Tabs */}
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#1a0d05] border border-[#78350f]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'signin'}
                    disabled={isBusy}
                    data-testid="auth-tab-signin"
                    onClick={() => handleSelectTab('signin')}
                    className={`min-h-[44px] px-3 py-2 rounded-xl font-laser uppercase text-sm leading-none whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      activeTab === 'signin'
                        ? 'bg-[#f59e0b] text-[#231208] border border-[#fef08a] shadow-[0_2px_0_#92400e]'
                        : 'text-[#fde68a]/80 hover:text-[#fde047] hover:bg-[#261409]'
                    }`}
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>{t.authSignInTab}</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'signup'}
                    disabled={isBusy}
                    data-testid="auth-tab-signup"
                    onClick={() => handleSelectTab('signup')}
                    className={`min-h-[44px] px-3 py-2 rounded-xl font-laser uppercase text-sm leading-none whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      activeTab === 'signup'
                        ? 'bg-[#f59e0b] text-[#231208] border border-[#fef08a] shadow-[0_2px_0_#92400e]'
                        : 'text-[#fde68a]/80 hover:text-[#fde047] hover:bg-[#261409]'
                    }`}
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>{t.authSignUpTab}</span>
                  </button>
                </div>

                {activeTab === 'signin' ? (
                  /* SIGN-IN TAB: Username + Password */
                  <form
                    data-testid="auth-form-signin"
                    onSubmit={handlePasswordSignInSubmit}
                    className="flex flex-col gap-3"
                    noValidate
                  >
                    <p className="text-xs font-medium text-[#fde68a]/80 text-center">
                      {t.authSignInSub}
                    </p>

                    <div
                      role="tablist"
                      aria-label="Sign-In method"
                      className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#1a0d05] border border-[#78350f]/70"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={signInMode === 'username'}
                        data-testid="auth-signin-mode-username"
                        onClick={() => {
                          setSignInMode('username');
                          setSignInError(null);
                          setSignInPhoneError(null);
                        }}
                        className={`min-h-[34px] rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          signInMode === 'username'
                            ? 'bg-[#f59e0b] text-[#231208]'
                            : 'text-[#fde68a]/80 hover:text-[#fef3c7]'
                        }`}
                      >
                        {t.authUsernameLabel}
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={signInMode === 'phone'}
                        data-testid="auth-signin-mode-phone"
                        onClick={() => {
                          setSignInMode('phone');
                          setSignInError(null);
                          setSignInPhoneError(null);
                        }}
                        className={`min-h-[34px] rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          signInMode === 'phone'
                            ? 'bg-[#f59e0b] text-[#231208]'
                            : 'text-[#fde68a]/80 hover:text-[#fef3c7]'
                        }`}
                      >
                        {t.authPhoneNumberLabel}
                      </button>
                    </div>

                    {signInMode === 'username' ? (
                      <div>
                        <label
                          htmlFor="buna-signin-username"
                          className="block text-xs font-bold text-[#fcd34d] mb-1.5"
                        >
                          {t.authUsernameLabel}
                        </label>
                        <input
                          id="buna-signin-username"
                          data-testid="auth-signin-username-input"
                          type="text"
                          autoComplete="username"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          maxLength={31}
                          disabled={isBusy}
                          aria-invalid={Boolean(signInError || !signInUsernameValidation.valid)}
                          placeholder={t.authUsernamePlaceholder}
                          value={signInUsername}
                          onChange={(e) => {
                            setSignInUsername(e.target.value.toLowerCase());
                            if (signInError) setSignInError(null);
                          }}
                          className={`w-full h-[48px] rounded-xl bg-[#1a0d05] border ${
                            signInError || !signInUsernameValidation.valid
                              ? 'border-[#f87171] focus:border-[#f87171]'
                              : 'border-[#78350f] focus:border-[#f59e0b]'
                          } focus:outline-none px-3.5 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35`}
                        />
                        {!signInUsernameValidation.valid && !signInError && (
                          <p
                            data-testid="auth-signin-username-hint"
                            className="mt-1 text-[11px] font-bold text-[#f87171] leading-snug"
                          >
                            {signInUsernameValidation.error}
                          </p>
                        )}
                      </div>
                    ) : (
                      <InternationalPhoneField
                        id="buna-signin-phone"
                        label={t.authPhoneNumberLabel}
                        required
                        template={signInPhoneTemplate}
                        value={signInPhoneDigits}
                        onChange={(formatted) => {
                          setSignInPhoneDigits(formatted);
                          if (signInPhoneError) setSignInPhoneError(null);
                          if (signInError) setSignInError(null);
                        }}
                        onOpenCountryPicker={() => handleOpenCountryPicker('signin')}
                        countryPickerExpanded={countryPickerTarget === 'signin'}
                        disabled={isBusy}
                        error={signInPhoneError}
                        inputRef={signInPhoneInputRef}
                        countryBtnTestId="auth-signin-phone-country-btn"
                        inputTestId="auth-signin-phone-input"
                        errorTestId="auth-signin-phone-error"
                      />
                    )}

                    <div>
                      <label
                        htmlFor="buna-signin-password"
                        className="block text-xs font-bold text-[#fcd34d] mb-1.5"
                      >
                        {t.authPasswordLabel}
                      </label>
                      <div className="relative">
                        <input
                          id="buna-signin-password"
                          data-testid="auth-signin-password-input"
                          type={showSignInPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          maxLength={128}
                          disabled={isBusy}
                          aria-invalid={Boolean(signInError)}
                          placeholder={t.authPasswordPlaceholder}
                          value={signInPassword}
                          onChange={(e) => {
                            setSignInPassword(e.target.value);
                            if (signInError) setSignInError(null);
                          }}
                          className={`w-full h-[48px] rounded-xl bg-[#1a0d05] border ${
                            signInError
                              ? 'border-[#f87171] focus:border-[#f87171]'
                              : 'border-[#78350f] focus:border-[#f59e0b]'
                          } focus:outline-none pl-3.5 pr-12 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignInPassword((prev) => !prev)}
                          aria-label={showSignInPassword ? t.authHidePassword : t.authShowPassword}
                          data-testid="auth-signin-toggle-password-btn"
                          className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 min-w-[40px] min-h-[40px] rounded-lg text-[#fde68a]/70 hover:text-[#fde047] flex items-center justify-center cursor-pointer"
                        >
                          {showSignInPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {signInError && (
                        <p
                          role="alert"
                          data-testid="auth-signin-error"
                          className="mt-1.5 flex items-start gap-1.5 text-xs font-bold text-[#f87171] leading-snug"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{signInError}</span>
                        </p>
                      )}
                      <div className="flex justify-end mt-1">
                        <button
                          key={forgotGlowActive ? `forgot-glow-${forgotGlowPulse}` : 'forgot-idle'}
                          type="button"
                          disabled={isBusy}
                          data-testid="auth-forgot-password-btn"
                          data-glow={forgotGlowActive ? 'true' : 'false'}
                          onClick={handleOpenForgotPassword}
                          className={`min-h-[30px] px-2 py-0.5 rounded-lg border border-transparent text-xs font-semibold text-[#fcd34d]/85 hover:text-[#fde047] hover:underline focus:outline-none cursor-pointer disabled:opacity-50 transition-colors ${
                            forgotGlowActive ? 'animate-forgot-password-glow' : ''
                          }`}
                        >
                          {t.authForgotPasswordLink}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isBusy}
                      data-testid="auth-signin-submit-btn"
                      className="w-full min-h-[48px] mt-1 py-3 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 active:scale-[0.98] text-[#231208] font-laser uppercase text-base leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center gap-2 cursor-pointer transition-transform duration-150"
                    >
                      {busyAction === 'signin' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{t.authSigningIn}</span>
                        </>
                      ) : (
                        <>
                          <LogIn className="w-4 h-4 shrink-0" />
                          <span>{t.authSignInBtn}</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  /* SIGN-UP TAB: Mandatory Username + Phone Number + Password -> Immediate Save & Profile Adjusting */
                  <form
                    data-testid="auth-step-phone-signup"
                    onSubmit={handleDirectSignUpSubmit}
                    className="flex flex-col gap-3"
                    noValidate
                  >
                    <p className="text-xs font-medium text-[#fde68a]/80 text-center">
                      {t.authSignUpSub}
                    </p>

                    {/* Mandatory Username */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="buna-signup-username"
                          className="block text-xs font-bold text-[#fcd34d]"
                        >
                          {t.authUsernameLabel}{' '}
                          <span aria-hidden="true" className="text-[#fbbf24]">
                            *
                          </span>
                        </label>
                        {signUpUsernameAvail === 'checking' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#fde68a]/70">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{t.authChecking}</span>
                          </span>
                        )}
                        {signUpUsernameAvail === 'available' && !signUpUsernameError && (
                          <span
                            data-testid="auth-signup-username-available"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4ade80]"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <input
                        ref={signUpUsernameInputRef}
                        id="buna-signup-username"
                        data-testid="auth-signup-username-input"
                        type="text"
                        required
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={30}
                        disabled={isBusy}
                        aria-invalid={Boolean(signUpUsernameError)}
                        placeholder={t.authUsernamePlaceholder}
                        value={signUpUsername}
                        onChange={(e) => {
                          setSignUpUsername(e.target.value.toLowerCase());
                          signUpUsernameReqIdRef.current += 1;
                          setSignUpUsernameAvail('idle');
                          if (signUpUsernameError) setSignUpUsernameError(null);
                          if (signUpGeneralError) setSignUpGeneralError(null);
                        }}
                        onBlur={() => void handleSignUpUsernameBlur()}
                        className={`w-full h-[46px] rounded-xl bg-[#1a0d05] border ${
                          signUpUsernameError
                            ? 'border-[#f87171] focus:border-[#f87171]'
                            : 'border-[#78350f] focus:border-[#f59e0b]'
                        } focus:outline-none px-3.5 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35`}
                      />
                      {signUpUsernameError && (
                        <div role="alert" data-testid="auth-signup-username-error" className="mt-1">
                          <p className="flex items-start gap-1.5 text-xs font-bold text-[#f87171] leading-snug">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{signUpUsernameError}</span>
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Mandatory Phone Number (with 230+ Country Dial-Code Picker) */}
                    <InternationalPhoneField
                      id="buna-phone-input"
                      label={t.authPhoneNumberLabel}
                      required
                      template={selectedTemplate}
                      value={phoneDigitsDisplay}
                      onChange={handlePhoneInputChange}
                      onBlur={() => void handleSignUpPhoneBlur()}
                      onOpenCountryPicker={() => handleOpenCountryPicker('signup')}
                      countryPickerExpanded={countryPickerTarget === 'signup'}
                      disabled={isBusy}
                      error={phoneError}
                      availability={phoneAvail}
                      checkingLabel={t.authChecking}
                      inputRef={phoneInputRef}
                      countryBtnTestId="auth-phone-country-btn"
                      inputTestId="auth-phone-input"
                      errorTestId="auth-phone-error"
                      availableTestId="auth-signup-phone-available"
                    />

                    {/* Mandatory Password */}
                    <div>
                      <label
                        htmlFor="buna-signup-password"
                        className="block text-xs font-bold text-[#fcd34d] mb-1"
                      >
                        {t.authPasswordLabel}{' '}
                        <span aria-hidden="true" className="text-[#fbbf24]">
                          *
                        </span>
                      </label>
                      <div className="relative">
                        <input
                          ref={signUpPasswordInputRef}
                          id="buna-signup-password"
                          data-testid="auth-signup-password-input"
                          type={showSignUpPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          maxLength={128}
                          disabled={isBusy}
                          aria-invalid={Boolean(signUpPasswordError)}
                          placeholder={t.authNewPasswordPlaceholder}
                          value={signUpPassword}
                          onChange={(e) => {
                            setSignUpPassword(e.target.value);
                            if (signUpPasswordError) setSignUpPasswordError(null);
                            if (signUpGeneralError) setSignUpGeneralError(null);
                          }}
                          onBlur={handleSignUpPasswordBlur}
                          className={`w-full h-[46px] rounded-xl bg-[#1a0d05] border ${
                            signUpPasswordError
                              ? 'border-[#f87171] focus:border-[#f87171]'
                              : 'border-[#78350f] focus:border-[#f59e0b]'
                          } focus:outline-none pl-3.5 pr-12 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignUpPassword((prev) => !prev)}
                          aria-label={showSignUpPassword ? t.authHidePassword : t.authShowPassword}
                          data-testid="auth-signup-toggle-password-btn"
                          className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 min-w-[40px] min-h-[40px] rounded-lg text-[#fde68a]/70 hover:text-[#fde047] flex items-center justify-center cursor-pointer"
                        >
                          {showSignUpPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <PasswordRuleChecklist password={signUpPassword} testIdPrefix="signup-pw-rule" />
                      {signUpPasswordError && (
                        <div role="alert" data-testid="auth-signup-password-error" className="mt-1">
                          <p className="flex items-start gap-1.5 text-xs font-bold text-[#f87171] leading-snug">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{signUpPasswordError}</span>
                          </p>
                        </div>
                      )}
                    </div>

                    {signUpGeneralError && (
                      <p
                        role="alert"
                        data-testid="auth-signup-error"
                        className="flex items-start gap-1.5 text-xs font-bold text-[#f87171] leading-snug"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{signUpGeneralError}</span>
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={isBusy || isSignUpBlocked}
                      data-testid="auth-phone-submit-btn"
                      className="w-full min-h-[48px] mt-1 py-3 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 active:scale-[0.98] text-[#231208] font-laser uppercase text-base leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center gap-2 cursor-pointer transition-transform duration-150"
                    >
                      {busyAction === 'signup' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{t.authCreatingAccount}</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4 shrink-0" />
                          <span>{t.authCreateAccountBtn}</span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            ) : step === 'forgot-password' ? (
              /* Forgot Password Info View (credentials permanently locked post-Sign-Up) */
              <div data-testid="auth-step-forgot-password" className="flex flex-col gap-3">
                <div className="flex items-center justify-start">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleBackNavigation}
                    aria-label={t.authBack}
                    data-testid="auth-back-btn"
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] border border-[#78350f] text-xs font-bold text-[#fde68a] cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{t.authBack}</span>
                  </button>
                </div>
                <div className="text-center space-y-2 py-2">
                  <div className="mx-auto w-11 h-11 rounded-2xl bg-[#1a0d05] border border-[#f59e0b]/60 flex items-center justify-center">
                    <KeyRound className="w-5 h-5 text-[#fde047]" />
                  </div>
                  <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight">
                    {t.authForgotTitle}
                  </h2>
                  <p className="text-xs font-medium text-[#fde68a]/90 leading-relaxed px-2">
                    Your registered username, phone number, and password are permanently locked after Sign-Up to protect your account.
                  </p>
                  <div className="rounded-2xl bg-[#1a0d05] border border-[#d97706]/60 p-3 text-center space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#fcd34d]">
                      Contact Support
                    </p>
                    <p className="text-sm font-extrabold text-[#fef3c7] select-all">
                      t.me/spursfanforever (Heni Martin)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleBackNavigation}
                  className="w-full min-h-[46px] py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#231208] font-laser uppercase text-base leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center cursor-pointer"
                >
                  {t.authBack}
                </button>
              </div>
            ) : step === 'complete-profile' ? (
              /* Post-Sign-Up Step: Profile Adjusting / Complete Profile */
              <form
                data-testid="auth-step-complete-profile"
                onSubmit={handleCompleteProfileSubmit}
                className="flex flex-col gap-3"
                noValidate
              >
                <div className="text-center">
                  <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight">
                    {t.authCompleteProfileTitle}
                  </h2>
                </div>

                {/* Photo (empty outline, Upload Picture + square cropper OR 6x3 coffee ceremony avatar grid) */}
                <div className="rounded-2xl bg-[#1a0d05] border border-[#78350f] p-3 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <div className="relative inline-flex shrink-0 overflow-visible">
                      <div className="w-14 h-14 rounded-full bg-[#381d0e] border-2 border-[#f59e0b] overflow-hidden flex items-center justify-center">
                        {photoUrl ? (
                          <img
                            data-testid="auth-profile-avatar-preview"
                            src={photoUrl}
                            alt="Profile avatar preview"
                            referrerPolicy="no-referrer"
                            onError={() => {
                              setProfileImageMode('preset');
                              setAvatarId(null);
                              setCustomAvatarUrl(null);
                              setPhotoUrl(null);
                            }}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Camera className="w-6 h-6 text-[#fde68a]/50" />
                        )}
                      </div>
                      {photoUrl && (
                        <button
                          type="button"
                          aria-label="Remove profile photo"
                          data-testid="auth-profile-remove-photo-btn"
                          onClick={() => {
                            setProfileImageMode('preset');
                            setAvatarId(null);
                            setCustomAvatarUrl(null);
                            setPhotoUrl(null);
                            setAvatarUpdatedAt(Date.now());
                            setPhotoError(null);
                          }}
                          className="absolute -top-2 -right-2 z-10 w-7 h-7 p-0.5 rounded-full flex items-center justify-center cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde047]"
                        >
                          <span className="w-6 h-6 rounded-full bg-[#991b1b] group-hover:bg-[#b91c1c] border-2 border-[#241207] ring-1 ring-[#f87171]/75 text-white shadow-md flex items-center justify-center transition-colors">
                            <X className="w-3 h-3 stroke-[2.75]" />
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] font-bold text-[#fcd34d] min-w-0">
                        {t.authPhotoLabel}{' '}
                        <span className="text-[#fde68a]/50 font-medium">
                          {t.authOptionalLabel}
                        </span>
                      </div>
                      <input
                        ref={authAvatarFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        data-testid="auth-upload-photo-input"
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          e.currentTarget.value = '';
                          if (!file) return;
                          const validation = validateAvatarImageFile(file);
                          if (!validation.valid) {
                            setPhotoError(validation.error);
                            return;
                          }
                          setPhotoError(null);
                          setCropFile(file);
                        }}
                        className="sr-only"
                      />
                      <button
                        type="button"
                        data-testid="auth-upload-photo-btn"
                        disabled={isBusy}
                        onClick={() => authAvatarFileInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-lg bg-[#381d0e] hover:bg-[#4a2613] disabled:opacity-50 border border-[#f59e0b]/70 text-[11px] font-bold text-[#fde047] flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Upload className="w-3 h-3 shrink-0" />
                        <span>Upload Picture</span>
                      </button>
                    </div>
                  </div>

                  <div
                    role="group"
                    aria-label="Ethiopian coffee ceremony avatars"
                    data-testid="auth-profile-avatar-list"
                    className="grid grid-cols-6 gap-2 pt-0.5"
                  >
                    {PRESET_AVATARS.map((preset) => {
                      const isSelected = profileImageMode === 'preset' && avatarId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.label}
                          aria-label={`Choose ${preset.label} avatar`}
                          aria-pressed={isSelected}
                          data-testid={`auth-avatar-${preset.id}`}
                          onClick={() => {
                            setProfileImageMode('preset');
                            setAvatarId(preset.id);
                            setCustomAvatarUrl(null);
                            setPhotoUrl(preset.dataUrl);
                            setAvatarUpdatedAt(Date.now());
                            setPhotoError(null);
                          }}
                          className={`aspect-square w-full min-w-[36px] min-h-[36px] rounded-full overflow-hidden border-2 cursor-pointer transition-transform duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde047] ${
                            isSelected
                              ? 'border-[#fde047] ring-2 ring-[#f59e0b]/60 scale-105'
                              : 'border-[#78350f] hover:border-[#d97706]'
                          }`}
                        >
                          <img
                            src={preset.dataUrl}
                            alt={preset.label}
                            className="w-full h-full object-cover object-center pointer-events-none"
                          />
                        </button>
                      );
                    })}
                  </div>

                  {photoError && (
                    <p className="text-[11px] font-bold text-[#f87171]">{photoError}</p>
                  )}
                </div>

                {/* Name */}
                <div>
                  <label
                    htmlFor="buna-profile-name"
                    className="block text-[11px] font-bold text-[#fcd34d] mb-1"
                  >
                    {t.authNameLabel}{' '}
                    <span aria-hidden="true" className="text-[#fbbf24]">
                      *
                    </span>
                  </label>
                  <input
                    id="buna-profile-name"
                    data-testid="auth-profile-name-input"
                    type="text"
                    required
                    maxLength={40}
                    placeholder={t.authNamePlaceholder}
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setProfileError(null);
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-3 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35"
                  />
                </div>

                {/* Locked Registered Username */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="buna-profile-username"
                      className="flex items-center gap-1.5 text-[11px] font-bold text-[#fcd34d]"
                    >
                      <span>{t.authUsernameLabel}</span>
                      <Lock className="w-3 h-3 text-[#fbbf24]" aria-hidden="true" />
                    </label>
                    <span className="text-[10px] font-semibold text-[#fde68a]/60">Locked</span>
                  </div>
                  <input
                    id="buna-profile-username"
                    data-testid="auth-profile-username-input"
                    type="text"
                    readOnly
                    disabled
                    value={profileUsername}
                    className="w-full min-h-[44px] rounded-xl bg-[#140a04] border border-[#78350f]/60 px-3 text-sm font-bold text-[#fde68a]/70 cursor-not-allowed"
                  />
                </div>

                {/* Locked Registered Phone Number */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="buna-profile-phone"
                      className="flex items-center gap-1.5 text-[11px] font-bold text-[#fcd34d]"
                    >
                      <span>{t.authPhoneNumberLabel}</span>
                      <Lock className="w-3 h-3 text-[#fbbf24]" aria-hidden="true" />
                    </label>
                    <span className="text-[10px] font-semibold text-[#fde68a]/60">Locked</span>
                  </div>
                  <input
                    id="buna-profile-phone"
                    data-testid="auth-profile-phone-input"
                    type="text"
                    readOnly
                    disabled
                    value={`+${profilePhoneTemplate.dialCode} ${profilePhoneDigits}`.trim()}
                    className="w-full min-h-[44px] rounded-xl bg-[#140a04] border border-[#78350f]/60 px-3 text-sm font-bold text-[#fde68a]/70 cursor-not-allowed tabular-nums"
                  />
                </div>

                {/* Age & Country */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="buna-profile-age"
                      className="block text-[11px] font-bold text-[#fcd34d] mb-1"
                    >
                      {t.authAgeLabel}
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
                      {t.authCountryLabel}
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

                {/* Gender & Language */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="buna-profile-gender"
                      className="block text-[11px] font-bold text-[#fcd34d] mb-1"
                    >
                      {t.authGenderLabel}
                    </label>
                    <select
                      id="buna-profile-gender"
                      data-testid="auth-profile-gender-select"
                      value={gender}
                      onChange={(e) => {
                        setGender(e.target.value as OnboardingGender);
                        setProfileError(null);
                      }}
                      className="w-full min-h-[44px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-2.5 text-xs font-bold text-[#fff8eb] cursor-pointer"
                    >
                      {GENDER_OPTIONS.map((opt) => (
                        <option key={opt} value={opt} className="bg-[#1a0d05] text-[#fff8eb]">
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="buna-profile-language"
                      className="block text-[11px] font-bold text-[#fcd34d] mb-1"
                    >
                      {t.languageLabel}
                    </label>
                    <LanguageFlagDropdown
                      id="buna-profile-language"
                      testId="auth-profile-language-select"
                      ariaLabel={t.languageLabel}
                      value={language}
                      onChange={(code) => handleLanguageChange(code)}
                      variant="field"
                      placement="top"
                    />
                  </div>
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
                      <span>{t.authSavingProfile}</span>
                    </>
                  ) : (
                    t.authSaveProfileBtn
                  )}
                </button>
              </form>
            ) : null}
          </>
        )}
      </div>
      {cropFile && (
        <AvatarCropModal
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onApply={(croppedDataUrl) => {
            setProfileImageMode('custom');
            setAvatarId(null);
            setCustomAvatarUrl(croppedDataUrl);
            setPhotoUrl(croppedDataUrl);
            setAvatarUpdatedAt(Date.now());
            setPhotoError(null);
            setCropFile(null);
          }}
        />
      )}
    </div>
  );
}
