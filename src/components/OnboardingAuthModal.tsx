import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  LogIn,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { LANGUAGE_OPTIONS, type LanguageCode } from '../game/i18n';
import type { PlayerProfile } from '../game/types';
import { processAvatarUploadFile } from '../services/avatarUpload';
import {
  DEFAULT_PHONE_COUNTRY_ISO,
  filterPhoneCountries,
  formatSubscriberDigits,
  getPhoneCountryTemplate,
  normalizePhoneToE164,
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
  sanitizeAvatarPhotoUrl,
  validateOnboardingAge,
  validateStrictAuthPassword,
  validateStrictAuthUsername,
  type OnboardingGender,
} from '../services/profileHelpers';
import {
  checkAuthAvailability,
  getTelegramMiniAppUser,
  resetPasswordWithPhone,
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
import { useLanguage } from './LanguageContext';
import { PasswordRuleChecklist } from './PasswordRuleChecklist';

type AuthStep = 'auth' | 'complete-profile' | 'forgot-password';
type AuthTab = 'signin' | 'signup';

interface OnboardingAuthModalProps {
  onAuthenticated: (
    session: BunaBoltSessionRecord,
    telegramUser: TelegramUser,
    hydratedProfile?: PlayerProfile,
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
  const [busyAction, setBusyAction] = useState<
    'signin' | 'signup' | 'profile' | 'forgot-confirm' | null
  >(null);
  const languageChangedInModalRef = useRef(false);

  // Username + Password Sign-In state
  const [signInUsername, setSignInUsername] = useState('');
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

  // Forgot Password recovery sub-view state (Username + Registered Phone + New Password)
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [showForgotNewPassword, setShowForgotNewPassword] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);

  // Sign-Up mandatory Username + Phone Number + Password state
  const [signUpUsername, setSignUpUsername] = useState('');
  const [signUpUsernameError, setSignUpUsernameError] = useState<string | null>(null);
  const [signUpUsernameAvail, setSignUpUsernameAvail] = useState<
    'idle' | 'checking' | 'available' | 'taken'
  >('idle');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [signUpPasswordError, setSignUpPasswordError] = useState<string | null>(null);
  const [signUpGeneralError, setSignUpGeneralError] = useState<string | null>(null);
  const [signUpSubmitAttempted, setSignUpSubmitAttempted] = useState(false);

  // International phone entry state (Sign-Up)
  const [selectedCountryIso, setSelectedCountryIso] = useState<string>(DEFAULT_PHONE_COUNTRY_ISO);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [countrySearchQuery, setCountrySearchQuery] = useState('');
  const [phoneDigitsDisplay, setPhoneDigitsDisplay] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phoneAvail, setPhoneAvail] = useState<
    'idle' | 'checking' | 'available' | 'taken'
  >('idle');
  const [verifiedPhoneFormatted, setVerifiedPhoneFormatted] = useState<string>('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const signUpUsernameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const signUpPasswordInputRef = useRef<HTMLInputElement | null>(null);
  const signUpUsernameReqIdRef = useRef(0);
  const signUpPhoneReqIdRef = useRef(0);
  const profileUsernameReqIdRef = useRef(0);

  // Created account & Profile Adjusting fields
  const [createdAccount, setCreatedAccount] = useState<{
    user: TelegramUser;
    account: BunaBoltUserRecord;
    session: BunaBoltSessionRecord;
  } | null>(null);
  const [fullName, setFullName] = useState('');
  const [profileUsername, setProfileUsername] = useState('');
  const [profileUsernameError, setProfileUsernameError] = useState<string | null>(null);
  const [profileUsernameAvail, setProfileUsernameAvail] = useState<
    'idle' | 'checking' | 'available' | 'taken'
  >('idle');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [ageInput, setAgeInput] = useState('');
  const [gender, setGender] = useState<OnboardingGender>('Male');
  const [country, setCountry] = useState<string>(DEFAULT_COUNTRY_NAME);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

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
    setCountryPickerOpen(false);
    setCountrySearchQuery('');
    if (tab === 'signup') {
      window.setTimeout(() => signUpUsernameInputRef.current?.focus(), 60);
    }
  };

  const handleOpenCountryPicker = () => {
    if (busyAction) return;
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
    setPhoneAvail('idle');
    setSignUpGeneralError(null);
    signUpPhoneReqIdRef.current += 1;
    setCountryPickerOpen(false);
    setCountrySearchQuery('');
    window.setTimeout(() => phoneInputRef.current?.focus(), 30);
  };

  const handlePhoneInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatSubscriberDigits(e.target.value, selectedTemplate);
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

  const handleProfileUsernameBlur = async () => {
    const check = validateStrictAuthUsername(profileUsername);
    if (!check.valid) {
      setProfileUsernameAvail('idle');
      setProfileUsernameError(check.error);
      return;
    }

    const reqId = ++profileUsernameReqIdRef.current;
    setProfileUsernameAvail('checking');
    setProfileUsernameError(null);
    try {
      const result = await checkAuthAvailability({ username: check.username });
      if (reqId !== profileUsernameReqIdRef.current) return;
      if (result.username && !result.username.available) {
        setProfileUsernameAvail('taken');
        setProfileUsernameError(
          result.username.error || 'This username is already taken. Please choose another one.',
        );
      } else if (result.username?.available) {
        setProfileUsernameAvail('available');
        setProfileUsernameError(null);
      } else {
        setProfileUsernameAvail('idle');
      }
    } catch {
      if (reqId !== profileUsernameReqIdRef.current) return;
      setProfileUsernameAvail('idle');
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

    const usernameCheck = validateStrictAuthUsername(signInUsername);
    if (!usernameCheck.valid) {
      setSignInError(usernameCheck.error);
      return;
    }
    if (!signInPassword) {
      setSignInError('Please enter your password.');
      return;
    }

    setMiniAppSignedOutThisSession(false);
    setBusyAction('signin');
    try {
      const result = await signInWithUsernamePassword({
        username: usernameCheck.username,
        password: signInPassword,
      });
      if (
        !languageChangedInModalRef.current &&
        result.account.language &&
        LANGUAGE_OPTIONS.some((opt) => opt.code === result.account.language)
      ) {
        setLanguage(result.account.language as LanguageCode);
      }
      const session = saveSessionFromUserRecord(result.account);
      delete failedAttemptsByUsernameRef.current[usernameCheck.username];
      if (forgotGlowTimerRef.current !== null) {
        window.clearTimeout(forgotGlowTimerRef.current);
        forgotGlowTimerRef.current = null;
      }
      setForgotGlowActive(false);
      onAuthenticated(session, result.user, result.profile);
    } catch (err) {
      const code = err instanceof TelegramAuthError ? err.errorCode : undefined;
      if (code === 'INVALID_CREDENTIALS') {
        setSignInError(t.authWrongPassword);
        const userKey = usernameCheck.username;
        const nextAttempts = (failedAttemptsByUsernameRef.current[userKey] ?? 0) + 1;
        failedAttemptsByUsernameRef.current[userKey] = nextAttempts;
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

  const forgotUsernameValidation = useMemo(() => {
    if (!forgotUsername.trim()) return { valid: true as const };
    return validateStrictAuthUsername(forgotUsername);
  }, [forgotUsername]);

  const handleOpenForgotPassword = () => {
    if (busyAction) return;
    setForgotError(null);
    setForgotUsername(normalizeAuthUsername(signInUsername));
    setForgotPhone('');
    setForgotNewPassword('');
    setShowForgotNewPassword(false);
    setStep('forgot-password');
  };

  const handleResetForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setForgotError(null);

    const usernameCheck = validateStrictAuthUsername(forgotUsername);
    if (!usernameCheck.valid) {
      setForgotError(usernameCheck.error);
      return;
    }

    const cleanPhone = normalizePhoneToE164(forgotPhone);
    if (!cleanPhone) {
      setForgotError(PHONE_AUTH_ERRORS.INVALID_FORMAT);
      return;
    }

    const pwCheck = validateStrictAuthPassword(forgotNewPassword);
    if (!pwCheck.valid) {
      setForgotError(pwCheck.error);
      return;
    }

    setMiniAppSignedOutThisSession(false);
    setBusyAction('forgot-confirm');
    try {
      const result = await resetPasswordWithPhone({
        username: usernameCheck.username,
        phoneNumber: cleanPhone,
        newPassword: pwCheck.password,
      });
      if (
        !languageChangedInModalRef.current &&
        result.account.language &&
        LANGUAGE_OPTIONS.some((opt) => opt.code === result.account.language)
      ) {
        setLanguage(result.account.language as LanguageCode);
      }
      const session = saveSessionFromUserRecord(result.account);
      delete failedAttemptsByUsernameRef.current[usernameCheck.username];
      if (forgotGlowTimerRef.current !== null) {
        window.clearTimeout(forgotGlowTimerRef.current);
        forgotGlowTimerRef.current = null;
      }
      setForgotGlowActive(false);
      onAuthenticated(session, result.user, result.profile);
    } catch (err) {
      setForgotError(
        err instanceof Error ? err.message : 'Unable to reset password. Please try again.',
      );
    } finally {
      setBusyAction(null);
    }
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
    const prefilledPhoto = sanitizeAvatarPhotoUrl(liveTgUser?.photo_url);

    setBusyAction('signup');
    try {
      const created = await signUpWithCredentials({
        username: usernameCheck.username,
        phoneNumber: parsedPhone.e164,
        countryDialCode: `+${selectedTemplate.dialCode}`,
        password: pwCheck.password,
        ...(prefilledName ? { displayName: prefilledName } : {}),
        language,
        ...(prefilledPhoto ? { photoUrl: prefilledPhoto } : {}),
      });

      const session = saveSessionFromUserRecord(created.account);
      setCreatedAccount({
        user: created.user,
        account: created.account,
        session,
      });
      setVerifiedPhoneFormatted(parsedPhone.formatted);
      setFullName(prefilledName || created.account.displayName || '');
      setPhotoUrl(sanitizeAvatarPhotoUrl(created.account.photoUrl) ?? prefilledPhoto);
      setProfileUsername(created.account.username ?? usernameCheck.username);
      setProfileUsernameError(null);
      setProfileUsernameAvail('idle');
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
    if (!createdAccount || busyAction) return;
    setProfileError(null);

    const cleanName = sanitizeAccountDisplayName(fullName);
    if (!cleanName) {
      setProfileError('Please enter your name.');
      return;
    }

    const usernameCheck = validateStrictAuthUsername(profileUsername);
    if (!usernameCheck.valid) {
      setProfileUsernameError(usernameCheck.error);
      setProfileError(usernameCheck.error);
      return;
    }
    if (profileUsernameAvail === 'taken') {
      const msg =
        profileUsernameError || 'This username is already taken. Please choose another one.';
      setProfileUsernameError(msg);
      setProfileError(msg);
      return;
    }

    const ageCheck = validateOnboardingAge(ageInput);
    if (!ageCheck.valid) {
      setProfileError(ageCheck.error);
      return;
    }

    setBusyAction('profile');
    try {
      const serverResult = await updateTelegramAccountProfile({
        name: cleanName,
        username: usernameCheck.username,
        photoUrl,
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
        username: usernameCheck.username,
        photoUrl,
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
        photoUrl: fallbackLocal.account.photoUrl,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to finish updating your profile. Please try again.';
      if (
        err instanceof TelegramAuthError &&
        (err.errorCode === 'USERNAME_TAKEN' ||
          err.errorCode === 'USERNAME_REQUIRED' ||
          err.errorCode === 'USERNAME_INVALID')
      ) {
        setProfileUsernameError(msg);
        if (err.errorCode === 'USERNAME_TAKEN') setProfileUsernameAvail('taken');
      }
      setProfileError(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackNavigation = () => {
    if (busyAction) return;
    setCountryPickerOpen(false);
    setCountrySearchQuery('');
    if (step === 'forgot-password') {
      setForgotError(null);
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
          countryPickerOpen ? 'h-[min(86vh,560px)] flex flex-col overflow-hidden' : 'max-h-[92vh] overflow-y-auto'
        }`}
      >
        {countryPickerOpen && step === 'auth' && activeTab === 'signup' ? (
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

              <div className="relative flex items-center shrink-0 rounded-xl bg-[#1a0d05] hover:bg-[#32190b] border border-[#78350f] focus-within:border-[#f59e0b] px-2.5 py-1.5 min-h-[38px] sm:min-h-[40px] leading-none">
                <label htmlFor="buna-auth-language" className="sr-only">
                  {t.languageLabel}
                </label>
                <Globe
                  aria-hidden="true"
                  className="pointer-events-none w-3.5 h-3.5 text-[#fcd34d] shrink-0 mr-1"
                />
                <select
                  id="buna-auth-language"
                  data-testid="auth-language-select"
                  aria-label={t.languageLabel}
                  disabled={isBusy}
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
                  className="bg-transparent text-xs font-bold text-[#fde68a] leading-none focus:outline-none cursor-pointer appearance-none pr-4 max-w-[82px] sm:max-w-[98px] truncate"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code} className="bg-[#1a0d05] text-[#fff8eb]">
                      {opt.flag} {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none w-3.5 h-3.5 text-[#fde68a]/70 shrink-0 -ml-3.5"
                />
              </div>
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

                    {/* Mandatory Phone Number (with 200+ Country Dial-Code Picker) */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="buna-phone-input"
                          className="block text-xs font-bold text-[#fcd34d]"
                        >
                          {t.authPhoneNumberLabel}{' '}
                          <span aria-hidden="true" className="text-[#fbbf24]">
                            *
                          </span>
                        </label>
                        {phoneAvail === 'checking' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#fde68a]/70">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{t.authChecking}</span>
                          </span>
                        )}
                        {phoneAvail === 'available' && !phoneError && (
                          <span
                            data-testid="auth-signup-phone-available"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4ade80]"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                          </span>
                        )}
                      </div>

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
                          className={`shrink-0 h-[46px] px-2.5 rounded-xl bg-[#1a0d05] hover:bg-[#32190b] border ${
                            phoneError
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
                          required
                          inputMode="tel"
                          autoComplete="tel-national"
                          aria-invalid={Boolean(phoneError)}
                          placeholder={selectedTemplate.placeholder}
                          value={phoneDigitsDisplay}
                          onChange={handlePhoneInputChange}
                          onBlur={() => void handleSignUpPhoneBlur()}
                          disabled={isBusy}
                          className={`flex-1 min-w-0 h-[46px] rounded-xl bg-[#1a0d05] border ${
                            phoneError
                              ? 'border-[#f87171] focus:border-[#f87171]'
                              : 'border-[#78350f] focus:border-[#f59e0b]'
                          } focus:outline-none px-3 font-mono text-base font-bold tracking-wide text-[#fff8eb] placeholder:text-[#fde68a]/30 tabular-nums`}
                        />
                      </div>

                      <div className="mt-1 text-[11px] font-medium text-[#fde68a]/65 tabular-nums">
                        +{selectedTemplate.dialCode} {selectedTemplate.placeholder}
                      </div>

                      {phoneError && (
                        <div role="alert" data-testid="auth-phone-error" className="mt-1">
                          <p className="flex items-start gap-1.5 text-xs font-bold text-[#f87171] leading-snug">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{phoneError}</span>
                          </p>
                        </div>
                      )}
                    </div>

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
              /* Forgot Password Recovery Sub-View (OTP-free: Username + Registered Phone + New Password) */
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
                <div className="text-center space-y-1">
                  <div className="mx-auto w-11 h-11 rounded-2xl bg-[#1a0d05] border border-[#f59e0b]/60 flex items-center justify-center">
                    <KeyRound className="w-5 h-5 text-[#fde047]" />
                  </div>
                  <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight">
                    {t.authForgotTitle}
                  </h2>
                  <p className="text-xs font-medium text-[#fde68a]/85 leading-relaxed">
                    {t.authForgotSub}
                  </p>
                </div>

                <form
                  data-testid="auth-forgot-confirm-form"
                  onSubmit={(e) => void handleResetForgotPassword(e)}
                  className="flex flex-col gap-3"
                  noValidate
                >
                  <div>
                    <label
                      htmlFor="buna-forgot-username"
                      className="block text-xs font-bold text-[#fcd34d] mb-1"
                    >
                      {t.authUsernameLabel}
                    </label>
                    <input
                      id="buna-forgot-username"
                      data-testid="auth-forgot-username-input"
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={31}
                      disabled={isBusy}
                      aria-invalid={Boolean(forgotError || !forgotUsernameValidation.valid)}
                      placeholder={t.authUsernamePlaceholder}
                      value={forgotUsername}
                      onChange={(e) => {
                        setForgotUsername(e.target.value.toLowerCase());
                        if (forgotError) setForgotError(null);
                      }}
                      className={`w-full h-[46px] rounded-xl bg-[#1a0d05] border ${
                        forgotError || !forgotUsernameValidation.valid
                          ? 'border-[#f87171] focus:border-[#f87171]'
                          : 'border-[#78350f] focus:border-[#f59e0b]'
                      } focus:outline-none px-3.5 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35`}
                    />
                    {!forgotUsernameValidation.valid && !forgotError && (
                      <p className="mt-1 text-[11px] font-bold text-[#f87171] leading-snug">
                        {forgotUsernameValidation.error}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="buna-forgot-phone"
                      className="block text-xs font-bold text-[#fcd34d] mb-1"
                    >
                      {t.authPhoneNumberLabel}
                    </label>
                    <input
                      id="buna-forgot-phone"
                      data-testid="auth-forgot-phone-input"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      disabled={isBusy}
                      aria-invalid={Boolean(forgotError)}
                      placeholder="+251911223344"
                      value={forgotPhone}
                      onChange={(e) => {
                        setForgotPhone(e.target.value);
                        if (forgotError) setForgotError(null);
                      }}
                      className={`w-full h-[46px] rounded-xl bg-[#1a0d05] border ${
                        forgotError
                          ? 'border-[#f87171] focus:border-[#f87171]'
                          : 'border-[#78350f] focus:border-[#f59e0b]'
                      } focus:outline-none px-3.5 font-mono text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35 tabular-nums`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="buna-forgot-new-password"
                      className="block text-xs font-bold text-[#fcd34d] mb-1"
                    >
                      {t.authNewResetPasswordLabel}
                    </label>
                    <div className="relative">
                      <input
                        id="buna-forgot-new-password"
                        data-testid="auth-forgot-new-password-input"
                        type={showForgotNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        maxLength={128}
                        disabled={isBusy}
                        placeholder={t.authNewPasswordPlaceholder}
                        value={forgotNewPassword}
                        onChange={(e) => {
                          setForgotNewPassword(e.target.value);
                          if (forgotError) setForgotError(null);
                        }}
                        className="w-full min-h-[46px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none pl-3.5 pr-11 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35"
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotNewPassword((prev) => !prev)}
                        aria-label={showForgotNewPassword ? t.authHidePassword : t.authShowPassword}
                        data-testid="auth-forgot-toggle-password-btn"
                        className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 min-w-[40px] min-h-[40px] rounded-lg text-[#fde68a]/70 hover:text-[#fde047] flex items-center justify-center cursor-pointer"
                      >
                        {showForgotNewPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <PasswordRuleChecklist password={forgotNewPassword} testIdPrefix="forgot-pw-rule" />
                  </div>

                  {forgotError && (
                    <p
                      role="alert"
                      data-testid="auth-forgot-error"
                      className="flex items-start gap-1.5 text-xs font-bold text-[#f87171] leading-snug"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{forgotError}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isBusy}
                    data-testid="auth-forgot-confirm-btn"
                    className="w-full min-h-[48px] py-3 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 text-[#231208] font-laser uppercase text-base leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busyAction === 'forgot-confirm' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t.authResettingPassword}</span>
                      </>
                    ) : (
                      t.authResetPasswordBtn
                    )}
                  </button>
                </form>
              </div>
            ) : step === 'complete-profile' ? (
              /* Post-Sign-Up Step: Profile Adjusting / Complete Profile */
              <form
                data-testid="auth-step-complete-profile"
                onSubmit={handleCompleteProfileSubmit}
                className="flex flex-col gap-3"
                noValidate
              >
                <div className="text-center space-y-1">
                  <div
                    data-testid="auth-profile-verified-phone"
                    className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#4ade80] tabular-nums"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {verifiedPhoneFormatted
                        ? `${t.authPhoneVerified} · ${verifiedPhoneFormatted}`
                        : t.authPhoneVerified}
                    </span>
                  </div>
                  <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight">
                    {t.authCompleteProfileTitle}
                  </h2>
                </div>

                {/* Photo (Telegram pre-fill or empty outline, upload + 6x3 coffee ceremony avatar grid) */}
                <div className="rounded-2xl bg-[#1a0d05] border border-[#78350f] p-3 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <div className="relative inline-flex shrink-0 overflow-visible">
                      <div className="w-14 h-14 rounded-full bg-[#381d0e] border-2 border-[#f59e0b] overflow-hidden flex items-center justify-center">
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
                      </div>
                      {photoUrl && (
                        <button
                          type="button"
                          aria-label="Remove profile photo"
                          data-testid="auth-profile-remove-photo-btn"
                          onClick={() => setPhotoUrl(null)}
                          className="absolute -top-2 -right-2 z-10 w-7 h-7 p-0.5 rounded-full flex items-center justify-center cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde047]"
                        >
                          <span className="w-6 h-6 rounded-full bg-[#991b1b] group-hover:bg-[#b91c1c] border-2 border-[#241207] ring-1 ring-[#f87171]/75 text-white shadow-md flex items-center justify-center transition-colors">
                            <X className="w-3 h-3 stroke-[2.75]" />
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                      <div className="text-[11px] font-bold text-[#fcd34d] min-w-0">
                        {t.authPhotoLabel}{' '}
                        <span className="text-[#fde68a]/50 font-medium">
                          {t.authOptionalLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={uploadingPhoto}
                        data-testid="auth-profile-upload-photo-btn"
                        onClick={() => fileInputRef.current?.click()}
                        className="shrink-0 min-h-[34px] px-3 py-1.5 rounded-lg bg-[#381d0e] hover:bg-[#4a2612] border border-[#d97706]/60 text-[11px] font-bold text-[#fef3c7] cursor-pointer disabled:opacity-60"
                      >
                        {uploadingPhoto ? t.authLoading : t.authUploadBtn}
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
                      const isSelected = photoUrl === preset.dataUrl;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.label}
                          aria-label={`Choose ${preset.label} avatar`}
                          aria-pressed={isSelected}
                          data-testid={`auth-avatar-${preset.id}`}
                          onClick={() => {
                            setPhotoUrl(preset.dataUrl);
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

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleAvatarFileChange}
                  />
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

                {/* Editable Mandatory Username (pre-filled from Sign-Up) */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="buna-profile-username"
                      className="block text-[11px] font-bold text-[#fcd34d]"
                    >
                      {t.authUsernameLabel}{' '}
                      <span aria-hidden="true" className="text-[#fbbf24]">
                        *
                      </span>
                    </label>
                    {profileUsernameAvail === 'checking' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#fde68a]/70">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>{t.authChecking}</span>
                      </span>
                    )}
                    {profileUsernameAvail === 'available' && !profileUsernameError && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4ade80]">
                        <CheckCircle2 className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <input
                    id="buna-profile-username"
                    data-testid="auth-profile-username-input"
                    type="text"
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={30}
                    aria-invalid={Boolean(profileUsernameError || !profileUsernameValidation.valid)}
                    placeholder={t.authUsernamePlaceholder}
                    value={profileUsername}
                    onChange={(e) => {
                      setProfileUsername(e.target.value.toLowerCase());
                      profileUsernameReqIdRef.current += 1;
                      setProfileUsernameAvail('idle');
                      setProfileUsernameError(null);
                      setProfileError(null);
                    }}
                    onBlur={() => void handleProfileUsernameBlur()}
                    className={`w-full min-h-[44px] rounded-xl bg-[#1a0d05] border ${
                      profileUsernameError || !profileUsernameValidation.valid
                        ? 'border-[#f87171] focus:border-[#f87171]'
                        : 'border-[#78350f] focus:border-[#f59e0b]'
                    } focus:outline-none px-3 text-sm font-bold text-[#fff8eb] placeholder:text-[#fde68a]/35`}
                  />
                  {(profileUsernameError || !profileUsernameValidation.valid) && (
                    <p
                      data-testid="auth-profile-username-error"
                      className="mt-1 text-[11px] font-bold text-[#f87171] leading-snug"
                    >
                      {profileUsernameError ||
                        (!profileUsernameValidation.valid ? profileUsernameValidation.error : '')}
                    </p>
                  )}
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
                    <select
                      id="buna-profile-language"
                      data-testid="auth-profile-language-select"
                      value={language}
                      onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
                      className="w-full min-h-[44px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-2.5 text-xs font-bold text-[#fff8eb] cursor-pointer"
                    >
                      {LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code} className="bg-[#1a0d05] text-[#fff8eb]">
                          {opt.flag} {opt.label}
                        </option>
                      ))}
                    </select>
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
                  disabled={isBusy || profileUsernameAvail === 'taken'}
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
    </div>
  );
}
