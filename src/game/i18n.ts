export type LanguageCode = 'en' | 'am' | 'es' | 'de' | 'ru' | 'zh' | 'ar';

export interface LanguageOption {
  code: LanguageCode;
  flag: string;
  label: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
}

export const LANGUAGE_STORAGE_KEY = 'buna_bolt_language_v1';

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', flag: '🇺🇸', label: 'English', englishName: 'English', dir: 'ltr' },
  { code: 'am', flag: '🇪🇹', label: 'አማርኛ', englishName: 'Amharic', dir: 'ltr' },
  { code: 'es', flag: '🇪🇸', label: 'Español', englishName: 'Spanish', dir: 'ltr' },
  { code: 'de', flag: '🇩🇪', label: 'Deutsch', englishName: 'German', dir: 'ltr' },
  { code: 'ru', flag: '🇷🇺', label: 'Русский', englishName: 'Russian', dir: 'ltr' },
  { code: 'zh', flag: '🇨🇳', label: '中文', englishName: 'Chinese', dir: 'ltr' },
  { code: 'ar', flag: '🇸🇦', label: 'العربية', englishName: 'Arabic', dir: 'rtl' },
];

export interface Translations {
  // Common / Lobby
  settings: string;
  telegram: string;
  sini: string;
  rekebot: string;
  rekebots: string;
  highScore: string;
  multiplier: string;
  runNow: string;
  me: string;
  missions: string;
  leaders: string;
  controlsHint: string;
  close: string;
  cancel: string;
  retry: string;
  completed: string;

  // Loading
  tapToContinue: string;
  tipLabel: string;

  // HUD
  score: string;
  distance: string;
  missionComplete: string;
  muteAudio: string;
  unmuteAudio: string;
  pauseGame: string;

  // Pause
  paused: string;
  pausedSub: string;
  resumeRun: string;
  restart: string;
  mainMenu: string;

  // Game Over
  runEnded: string;
  newPersonalBest: string;
  bunaSpilled: string;
  finalScore: string;
  missionsCompleted: string;
  setComplete: string;
  syncSaving: string;
  syncSaved: string;
  syncError: string;
  personalBest: string;
  signInToPostScore: string;
  runAgain: string;
  menu: string;

  // Missions
  missionsTitle: string;
  multiplierLevel: string;
  setLabel: string;
  setReward: string;
  finishAllMissions: string;
  completedLabel: string;

  // Leaderboard
  leaderboardTitle: string;
  leaderboardSub: string;
  signInToSync: string;
  signIn: string;
  loadingRankings: string;
  noOnlineRuns: string;

  // Settings
  settingsTitle: string;
  languageLabel: string;
  masterAudio: string;
  active: string;
  muted: string;
  spatialSfxVolume: string;
  soundtrackSlotTitle: string;
  soundtrackSlotHint: string;
  selectSoundtrackFile: string;
  pasteSoundtrackUrl: string;
  load: string;
  remove: string;
  musicVolume: string;
  progressAndData: string;
  resetWarningBody: string;
  resetAllProgress: string;
  resetConfirmPrompt: string;
  confirmReset: string;
  resetting: string;
  resetSuccess: string;
  resetFailed: string;

  // Me / Wardrobe
  meTitle: string;
  swipeHint: string;
  swipeToBrowse: string;
  needMoreSini: string;
  select: string;
  unlockPrompt: string;
  remainingBalance: string;
  confirmPurchase: string;

  // Telegram Notice
  telegramSignInTitle: string;
  botConfig: string;
  tryAgain: string;

  // Me Tabs & Submenus
  tabCharacters: string;
  tabPowerUps: string;
  tabSurpriseBox: string;
  levelLabel: string;
  maxLevel: string;
  upgrade: string;
  openSurpriseBox: string;
  opening: string;
  claim: string;
  openAnother: string;
  surpriseBoxHint: string;

  // Shop / Telegram Stars
  buy: string;
  shopTitle: string;
  siniPacks: string;
  rekebotPacks: string;

  // Purchase Pop-ups
  upgradePrompt: string;
  remainingCurrencyBalance: string;
  notEnoughCurrencyTitle: string;
  notEnoughCurrencyBody: string;
  needMoreCurrency: string;
}

export const TRANSLATIONS: Record<LanguageCode, Translations> = {
  en: {
    settings: 'Settings',
    telegram: 'Telegram',
    sini: 'Sini',
    rekebot: 'Rekebot',
    rekebots: 'Rekebots',
    highScore: 'High Score',
    multiplier: 'Multiplier',
    runNow: 'RUN NOW',
    me: 'Me',
    missions: 'Missions',
    leaders: 'Leaders',
    controlsHint: '← → / Swipe Lane · ↑ Jump · ↓ Slide · P Pause',
    close: 'Close',
    cancel: 'Cancel',
    retry: 'Retry',
    completed: 'Completed',
    tapToContinue: 'TAP TO CONTINUE',
    tipLabel: 'Tip',
    score: 'Score',
    distance: 'Distance',
    missionComplete: 'Mission Complete',
    muteAudio: 'Mute Audio',
    unmuteAudio: 'Unmute Audio',
    pauseGame: 'Pause Game',
    paused: 'PAUSED',
    pausedSub: 'Your buna stays hot while we wait.',
    resumeRun: 'Resume Run',
    restart: 'Restart',
    mainMenu: 'Main Menu',
    runEnded: 'Run Ended',
    newPersonalBest: 'NEW PERSONAL BEST!',
    bunaSpilled: 'BUNA SPILLED!',
    finalScore: 'Final Score',
    missionsCompleted: 'Missions Completed!',
    setComplete: 'Set Complete!',
    syncSaving: 'Syncing run to Global Leaderboard...',
    syncSaved: 'Synced to Cloud Profile & Global Leaderboard!',
    syncError: 'Saved locally (online sync retrying later).',
    personalBest: 'Personal Best',
    signInToPostScore: 'Sign in with Telegram to post your score globally',
    runAgain: 'Run Again',
    menu: 'Menu',
    missionsTitle: 'MISSIONS',
    multiplierLevel: 'Multiplier Level',
    setLabel: 'Set',
    setReward: 'Set Reward',
    finishAllMissions: 'Finish all 3 missions in this set',
    completedLabel: 'Completed',
    leaderboardTitle: 'GLOBAL LEADERBOARD',
    leaderboardSub: 'Verified online competition · Your Personal Best: {score}',
    signInToSync: 'Sign in with Telegram to submit your runs and sync your progress.',
    signIn: 'Sign In',
    loadingRankings: 'Loading global rankings...',
    noOnlineRuns: 'No online runs posted yet. Sign in with Telegram and set the first record on Addis streets!',
    settingsTitle: 'SETTINGS',
    languageLabel: 'Language',
    masterAudio: 'Master Audio',
    active: 'Active',
    muted: 'Muted',
    spatialSfxVolume: 'Spatial SFX Volume',
    soundtrackSlotTitle: 'Official Buna Bolt Soundtrack Slot',
    soundtrackSlotHint: 'Load your supplied background track (.mp3, .ogg, .wav) or attach via',
    selectSoundtrackFile: 'Select Soundtrack Audio File',
    pasteSoundtrackUrl: 'Or paste soundtrack audio URL...',
    load: 'Load',
    remove: 'Remove',
    musicVolume: 'Music Volume',
    progressAndData: 'Progress & Data',
    resetWarningBody: 'Reset all Sini, Rekebot, high scores, missions, and unlocked runners back to the beginning.',
    resetAllProgress: 'Reset All Progress',
    resetConfirmPrompt: 'Are you sure? This permanently erases your saved progress.',
    confirmReset: 'Confirm Reset',
    resetting: 'Resetting...',
    resetSuccess: 'All progress has been reset.',
    resetFailed: 'Reset failed. Please try again.',
    meTitle: 'ME',
    swipeHint: 'Swipe left/right',
    swipeToBrowse: '← Swipe to browse ({current}/{total}) →',
    needMoreSini: 'Need {count} more Sini',
    select: 'Select',
    unlockPrompt: 'Unlock {name} ({tag}) for {cost} Sini?',
    remainingBalance: 'Remaining balance after purchase: {balance} Sini',
    confirmPurchase: 'Confirm Purchase',
    telegramSignInTitle: 'TELEGRAM SIGN-IN',
    botConfig: 'Bot Configuration',
    tryAgain: 'Try Again',
    tabCharacters: 'Characters',
    tabPowerUps: 'Power-Ups',
    tabSurpriseBox: 'Surprise Box',
    levelLabel: 'Lvl {lvl}',
    maxLevel: 'MAX',
    upgrade: 'Upgrade',
    openSurpriseBox: 'Open Box (300 Sini)',
    opening: 'Opening...',
    claim: 'Claim Gift',
    openAnother: 'Open Another',
    surpriseBoxHint: 'Contains 1–3 Rekebots or 300–1,000 Sini!',
    buy: 'Buy',
    shopTitle: 'Stars Shop',
    siniPacks: 'Sini Packs',
    rekebotPacks: 'Rekebot Packs',
    upgradePrompt: 'Upgrade {name} to Level {level} (+5s) for {cost} {currency}?',
    remainingCurrencyBalance: 'Remaining balance after purchase: {balance} {currency}',
    notEnoughCurrencyTitle: 'Not Enough {currency}',
    notEnoughCurrencyBody: 'You need {missing} more {currency} to get {item}. Visit the shop to top up!',
    needMoreCurrency: 'Need {count} more {currency}',
  },
  am: {
    settings: 'ቅንብሮች',
    telegram: 'ቴሌግራም',
    sini: 'ሲኒ',
    rekebot: 'ረከቦት',
    rekebots: 'ረከቦቶች',
    highScore: 'ከፍተኛ ነጥብ',
    multiplier: 'ማባዣ',
    runNow: 'አሁን ሩጥ',
    me: 'እኔ',
    missions: 'ተልዕኮዎች',
    leaders: 'መሪዎች',
    controlsHint: '← → / መስመር ቀይር · ↑ ዝለል · ↓ ተንሸራተት · P አቁም',
    close: 'ዝጋ',
    cancel: 'ሰርዝ',
    retry: 'እንደገና ሞክር',
    completed: 'ተጠናቋል',
    tapToContinue: 'ለመቀጠል ይንኩ',
    tipLabel: 'ምክር',
    score: 'ነጥብ',
    distance: 'ርቀት',
    missionComplete: 'ተልዕኮ ተጠናቋል',
    muteAudio: 'ድምጽ ዝጋ',
    unmuteAudio: 'ድምጽ ክፈት',
    pauseGame: 'ጨዋታ አቁም',
    paused: 'ቆሟል',
    pausedSub: 'ቡናህ ትኩስ ሆኖ እየጠበቀህ ነው።',
    resumeRun: 'ሩጫውን ቀጥል',
    restart: 'እንደገና ጀምር',
    mainMenu: 'ዋና ምናሌ',
    runEnded: 'ሩጫው አብቅቷል',
    newPersonalBest: 'አዲስ ከፍተኛ ነጥብ!',
    bunaSpilled: 'ቡናው ተደፋ!',
    finalScore: 'የመጨረሻ ነጥብ',
    missionsCompleted: 'ተልዕኮዎች ተጠናቀዋል!',
    setComplete: 'ስብስብ ተጠናቋል!',
    syncSaving: 'ውጤትህን ወደ መሪዎች ሰሌዳ በማመሳሰል ላይ...',
    syncSaved: 'ወደ መሪዎች ሰሌዳ ተመዝግቧል!',
    syncError: 'በስልክህ ላይ ተቀምጧል (በኋላ ይመሳሰላል)።',
    personalBest: 'የግል ከፍተኛ',
    signInToPostScore: 'ነጥብህን ለመመዝገብ በቴሌግራም ግባ',
    runAgain: 'እንደገና ሩጥ',
    menu: 'ምናሌ',
    missionsTitle: 'ተልዕኮዎች',
    multiplierLevel: 'የማባዣ ደረጃ',
    setLabel: 'ስብስብ',
    setReward: 'የስብስብ ሽልማት',
    finishAllMissions: 'በዚህ ስብስብ ውስጥ ያሉትን 3 ተልዕኮዎች አጠናቅ',
    completedLabel: 'ተጠናቀዋል',
    leaderboardTitle: 'ዓለም አቀፍ መሪዎች',
    leaderboardSub: 'የተረጋገጠ ውድድር · የግል ከፍተኛህ፡ {score}',
    signInToSync: 'ሩጫዎችህን ለመላክ እና እድገትህን ለማመሳሰል በቴሌግራም ግባ።',
    signIn: 'ግባ',
    loadingRankings: 'ደረጃዎችን በመጫን ላይ...',
    noOnlineRuns: 'እስካሁን ምንም ውጤት የለም። በቴሌግራም ግባና የመጀመሪያውን ሪከርድ አስመዝግብ!',
    settingsTitle: 'ቅንብሮች',
    languageLabel: 'ቋንቋ',
    masterAudio: 'ዋና ድምጽ',
    active: 'ክፍት',
    muted: 'ዝግ',
    spatialSfxVolume: 'የድምጽ ውጤቶች መጠን',
    soundtrackSlotTitle: 'የቡና ቦልት ሙዚቃ ቦታ',
    soundtrackSlotHint: 'የራስህን ሙዚቃ (.mp3, .ogg, .wav) ጫን ወይም አገናኝ በ',
    selectSoundtrackFile: 'የሙዚቃ ፋይል ምረጥ',
    pasteSoundtrackUrl: 'ወይም የሙዚቃ አገናኝ አስገባ...',
    load: 'ጫን',
    remove: 'አስወግድ',
    musicVolume: 'የሙዚቃ መጠን',
    progressAndData: 'እድገት እና ውሂብ',
    resetWarningBody: 'ሁሉንም ሲኒ፣ ረከቦት፣ ከፍተኛ ነጥቦች፣ ተልዕኮዎች እና ሯጮች ወደ መጀመሪያው መልስ።',
    resetAllProgress: 'ሁሉንም እድገት ሰርዝ',
    resetConfirmPrompt: 'እርግጠኛ ነህ? ይህ የተቀመጠ እድገትህን በቋሚነት ይሰርዛል።',
    confirmReset: 'መሰረዝን አረጋግጥ',
    resetting: 'በመሰረዝ ላይ...',
    resetSuccess: 'ሁሉም እድገት ተሰርዟል።',
    resetFailed: 'መሰረዝ አልተሳካም። እንደገና ሞክር።',
    meTitle: 'እኔ',
    swipeHint: 'ወደ ግራ/ቀኝ ጠረግ አድርግ',
    swipeToBrowse: '← ለማሰስ ጠረግ አድርግ ({current}/{total}) →',
    needMoreSini: 'ተጨማሪ {count} ሲኒ ያስፈልጋል',
    select: 'ምረጥ',
    unlockPrompt: '{name} ({tag})ን በ{cost} ሲኒ መክፈት ይፈልጋሉ?',
    remainingBalance: 'ከግዢ በኋላ የሚቀረው፡ {balance} ሲኒ',
    confirmPurchase: 'ግዢውን አረጋግጥ',
    telegramSignInTitle: 'በቴሌግራም ግባ',
    botConfig: 'የቦት ቅንብር',
    tryAgain: 'እንደገና ሞክር',
    tabCharacters: 'ሯጮች',
    tabPowerUps: 'ጉልበቶች',
    tabSurpriseBox: 'ድንገተኛ ሣጥን',
    levelLabel: 'ደረጃ {lvl}',
    maxLevel: 'ከፍተኛ',
    upgrade: 'አሻሽል',
    openSurpriseBox: 'ሣጥን ክፈት (300 ሲኒ)',
    opening: 'እየተከፈተ...',
    claim: 'ስጦታ ውሰድ',
    openAnother: 'ሌላ ክፈት',
    surpriseBoxHint: 'ከ1–3 ረከቦት ወይም ከ300–1,000 ሲኒ ይዟል!',
    buy: 'ግዛ',
    shopTitle: 'የኮከብ ሱቅ',
    siniPacks: 'የሲኒ ጥቅል',
    rekebotPacks: 'የረከቦት ጥቅል',
    upgradePrompt: '{name}ን ወደ ደረጃ {level} (+5s) በ{cost} {currency} ማሻሻል ይፈልጋሉ?',
    remainingCurrencyBalance: 'ከግዢ በኋላ የሚቀረው፡ {balance} {currency}',
    notEnoughCurrencyTitle: 'በቂ {currency} የለም',
    notEnoughCurrencyBody: '{item}ን ለማግኘት ተጨማሪ {missing} {currency} ያስፈልግዎታል። ለመሙላት ወደ ሱቅ ይሂዱ!',
    needMoreCurrency: 'ተጨማሪ {count} {currency} ያስፈልጋል',
  },
  es: {
    settings: 'Ajustes',
    telegram: 'Telegram',
    sini: 'Sini',
    rekebot: 'Rekebot',
    rekebots: 'Rekebots',
    highScore: 'Récord',
    multiplier: 'Multiplicador',
    runNow: 'CORRER',
    me: 'Yo',
    missions: 'Misiones',
    leaders: 'Ranking',
    controlsHint: '← → / Deslizar carril · ↑ Saltar · ↓ Deslizarse · P Pausa',
    close: 'Cerrar',
    cancel: 'Cancelar',
    retry: 'Reintentar',
    completed: 'Completada',
    tapToContinue: 'TOCA PARA CONTINUAR',
    tipLabel: 'Consejo',
    score: 'Puntos',
    distance: 'Distancia',
    missionComplete: 'Misión Completada',
    muteAudio: 'Silenciar audio',
    unmuteAudio: 'Activar audio',
    pauseGame: 'Pausar juego',
    paused: 'PAUSA',
    pausedSub: 'Tu buna sigue caliente mientras esperamos.',
    resumeRun: 'Continuar',
    restart: 'Reiniciar',
    mainMenu: 'Menú principal',
    runEnded: 'Carrera terminada',
    newPersonalBest: '¡NUEVO RÉCORD PERSONAL!',
    bunaSpilled: '¡SE DERRAMÓ EL BUNA!',
    finalScore: 'Puntuación final',
    missionsCompleted: '¡Misiones completadas!',
    setComplete: '¡Serie completada!',
    syncSaving: 'Sincronizando con la clasificación global...',
    syncSaved: '¡Guardado en la nube y en el ranking global!',
    syncError: 'Guardado localmente (reintentando conexión).',
    personalBest: 'Récord personal',
    signInToPostScore: 'Inicia sesión con Telegram para publicar tu puntuación',
    runAgain: 'Correr otra vez',
    menu: 'Menú',
    missionsTitle: 'MISIONES',
    multiplierLevel: 'Nivel de multiplicador',
    setLabel: 'Serie',
    setReward: 'Recompensa de serie',
    finishAllMissions: 'Completa las 3 misiones de esta serie',
    completedLabel: 'Completadas',
    leaderboardTitle: 'CLASIFICACIÓN GLOBAL',
    leaderboardSub: 'Competición en línea · Tu récord: {score}',
    signInToSync: 'Inicia sesión con Telegram para enviar tus carreras y sincronizar tu progreso.',
    signIn: 'Entrar',
    loadingRankings: 'Cargando clasificación global...',
    noOnlineRuns: 'Aún no hay carreras en línea. ¡Inicia sesión con Telegram y marca el primer récord!',
    settingsTitle: 'AJUSTES',
    languageLabel: 'Idioma',
    masterAudio: 'Audio principal',
    active: 'Activo',
    muted: 'Silenciado',
    spatialSfxVolume: 'Volumen de efectos',
    soundtrackSlotTitle: 'Banda sonora de Buna Bolt',
    soundtrackSlotHint: 'Carga tu pista (.mp3, .ogg, .wav) o adjunta con',
    selectSoundtrackFile: 'Seleccionar archivo de audio',
    pasteSoundtrackUrl: 'O pega la URL del audio...',
    load: 'Cargar',
    remove: 'Quitar',
    musicVolume: 'Volumen de música',
    progressAndData: 'Progreso y datos',
    resetWarningBody: 'Restablece todos los Sini, Rekebot, récords, misiones y corredores desbloqueados.',
    resetAllProgress: 'Restablecer progreso',
    resetConfirmPrompt: '¿Estás seguro? Esto borrará permanentemente tu progreso guardado.',
    confirmReset: 'Confirmar',
    resetting: 'Restableciendo...',
    resetSuccess: 'Todo el progreso ha sido restablecido.',
    resetFailed: 'Error al restablecer. Inténtalo de nuevo.',
    meTitle: 'YO',
    swipeHint: 'Desliza izq./der.',
    swipeToBrowse: '← Desliza para explorar ({current}/{total}) →',
    needMoreSini: 'Necesitas {count} Sini más',
    select: 'Elegir',
    unlockPrompt: '¿Desbloquear {name} ({tag}) por {cost} Sini?',
    remainingBalance: 'Saldo restante tras la compra: {balance} Sini',
    confirmPurchase: 'Confirmar compra',
    telegramSignInTitle: 'ACCESO TELEGRAM',
    botConfig: 'Configuración del bot',
    tryAgain: 'Reintentar',
    tabCharacters: 'Personajes',
    tabPowerUps: 'Mejoras',
    tabSurpriseBox: 'Caja Sorpresa',
    levelLabel: 'Niv {lvl}',
    maxLevel: 'MÁX',
    upgrade: 'Mejorar',
    openSurpriseBox: 'Abrir Caja (300 Sini)',
    opening: 'Abriendo...',
    claim: 'Reclamar',
    openAnother: 'Abrir Otra',
    surpriseBoxHint: '¡Contiene 1–3 Rekebots o 300–1.000 Sinis!',
    buy: 'Comprar',
    shopTitle: 'Tienda Stars',
    siniPacks: 'Packs de Sini',
    rekebotPacks: 'Packs de Rekebot',
    upgradePrompt: '¿Mejorar {name} a nivel {level} (+5s) por {cost} {currency}?',
    remainingCurrencyBalance: 'Saldo restante tras la compra: {balance} {currency}',
    notEnoughCurrencyTitle: '{currency} insuficiente',
    notEnoughCurrencyBody: 'Necesitas {missing} {currency} más para conseguir {item}. ¡Visita la tienda para recargar!',
    needMoreCurrency: 'Necesitas {count} {currency} más',
  },
  de: {
    settings: 'Optionen',
    telegram: 'Telegram',
    sini: 'Sini',
    rekebot: 'Rekebot',
    rekebots: 'Rekebots',
    highScore: 'Bestwert',
    multiplier: 'Multiplikator',
    runNow: 'LOS LAUFEN',
    me: 'Ich',
    missions: 'Missionen',
    leaders: 'Rangliste',
    controlsHint: '← → / Spur wechseln · ↑ Springen · ↓ Rutschen · P Pause',
    close: 'Schließen',
    cancel: 'Abbrechen',
    retry: 'Nochmal',
    completed: 'Erledigt',
    tapToContinue: 'TIPPEN ZUM STARTEN',
    tipLabel: 'Tipp',
    score: 'Punkte',
    distance: 'Distanz',
    missionComplete: 'Mission erfüllt',
    muteAudio: 'Stummschalten',
    unmuteAudio: 'Ton aktivieren',
    pauseGame: 'Spiel pausieren',
    paused: 'PAUSE',
    pausedSub: 'Dein Buna bleibt heiß, während wir warten.',
    resumeRun: 'Weiterlaufen',
    restart: 'Neu starten',
    mainMenu: 'Hauptmenü',
    runEnded: 'Lauf beendet',
    newPersonalBest: 'NEUER PERSÖNLICHER REKORD!',
    bunaSpilled: 'BUNA VERSCHÜTTET!',
    finalScore: 'Endpunktzahl',
    missionsCompleted: 'Missionen erfüllt!',
    setComplete: 'Set abgeschlossen!',
    syncSaving: 'Wird mit der Rangliste synchronisiert...',
    syncSaved: 'In der Cloud & Rangliste gespeichert!',
    syncError: 'Lokal gespeichert (Online-Sync folgt später).',
    personalBest: 'Bestleistung',
    signInToPostScore: 'Melde dich mit Telegram an, um deinen Score zu teilen',
    runAgain: 'Nochmal laufen',
    menu: 'Menü',
    missionsTitle: 'MISSIONEN',
    multiplierLevel: 'Multiplikator-Stufe',
    setLabel: 'Set',
    setReward: 'Set-Belohnung',
    finishAllMissions: 'Schließe alle 3 Missionen in diesem Set ab',
    completedLabel: 'Erledigt',
    leaderboardTitle: 'WELTRANGLISTE',
    leaderboardSub: 'Online-Wettbewerb · Dein Rekord: {score}',
    signInToSync: 'Mit Telegram anmelden, um Läufe zu teilen und deinen Fortschritt zu synchronisieren.',
    signIn: 'Anmelden',
    loadingRankings: 'Rangliste wird geladen...',
    noOnlineRuns: 'Noch keine Online-Läufe. Melde dich mit Telegram an und setze den ersten Rekord!',
    settingsTitle: 'EINSTELLUNGEN',
    languageLabel: 'Sprache',
    masterAudio: 'Gesamtton',
    active: 'Aktiv',
    muted: 'Stumm',
    spatialSfxVolume: 'SFX-Lautstärke',
    soundtrackSlotTitle: 'Buna Bolt Soundtrack-Slot',
    soundtrackSlotHint: 'Eigene Audiodatei (.mp3, .ogg, .wav) laden oder per',
    selectSoundtrackFile: 'Soundtrack-Datei wählen',
    pasteSoundtrackUrl: 'Oder Audio-URL einfügen...',
    load: 'Laden',
    remove: 'Entfernen',
    musicVolume: 'Musiklautstärke',
    progressAndData: 'Fortschritt & Daten',
    resetWarningBody: 'Setzt alle Sini, Rekebot, Bestwerte, Missionen und Läufer komplett zurück.',
    resetAllProgress: 'Fortschritt zurücksetzen',
    resetConfirmPrompt: 'Bist du sicher? Dadurch wird dein Fortschritt dauerhaft gelöscht.',
    confirmReset: 'Zurücksetzen',
    resetting: 'Wird zurückgesetzt...',
    resetSuccess: 'Alle Fortschritte wurden zurückgesetzt.',
    resetFailed: 'Fehlgeschlagen. Bitte erneut versuchen.',
    meTitle: 'ICH',
    swipeHint: 'Links/rechts wischen',
    swipeToBrowse: '← Wischen ({current}/{total}) →',
    needMoreSini: 'Noch {count} Sini nötig',
    select: 'Wählen',
    unlockPrompt: '{name} ({tag}) für {cost} Sini freischalten?',
    remainingBalance: 'Restguthaben danach: {balance} Sini',
    confirmPurchase: 'Kauf bestätigen',
    telegramSignInTitle: 'TELEGRAM-ANMELDUNG',
    botConfig: 'Bot-Konfiguration',
    tryAgain: 'Erneut versuchen',
    tabCharacters: 'Charaktere',
    tabPowerUps: 'Power-Ups',
    tabSurpriseBox: 'Überraschungsbox',
    levelLabel: 'Stufe {lvl}',
    maxLevel: 'MAX',
    upgrade: 'Verbessern',
    openSurpriseBox: 'Box öffnen (300 Sini)',
    opening: 'Öffnen...',
    claim: 'Einsammeln',
    openAnother: 'Noch eine öffnen',
    surpriseBoxHint: 'Enthält 1–3 Rekebots oder 300–1.000 Sini!',
    buy: 'Kaufen',
    shopTitle: 'Stars-Shop',
    siniPacks: 'Sini-Pakete',
    rekebotPacks: 'Rekebot-Pakete',
    upgradePrompt: '{name} auf Stufe {level} (+5s) für {cost} {currency} verbessern?',
    remainingCurrencyBalance: 'Restguthaben danach: {balance} {currency}',
    notEnoughCurrencyTitle: 'Nicht genug {currency}',
    notEnoughCurrencyBody: 'Dir fehlen noch {missing} {currency} für {item}. Besuche den Shop zum Aufladen!',
    needMoreCurrency: 'Noch {count} {currency} nötig',
  },
  ru: {
    settings: 'Настройки',
    telegram: 'Telegram',
    sini: 'Сини',
    rekebot: 'Рекебот',
    rekebots: 'Рекеботы',
    highScore: 'Рекорд',
    multiplier: 'Множитель',
    runNow: 'БЕЖАТЬ',
    me: 'Я',
    missions: 'Миссии',
    leaders: 'Лидеры',
    controlsHint: '← → / Свайп · ↑ Прыжок · ↓ Подкат · P Пауза',
    close: 'Закрыть',
    cancel: 'Отмена',
    retry: 'Повторить',
    completed: 'Готово',
    tapToContinue: 'НАЖМИТЕ, ЧТОБЫ НАЧАТЬ',
    tipLabel: 'Совет',
    score: 'Счёт',
    distance: 'Дистанция',
    missionComplete: 'Миссия выполнена',
    muteAudio: 'Выключить звук',
    unmuteAudio: 'Включить звук',
    pauseGame: 'Пауза',
    paused: 'ПАУЗА',
    pausedSub: 'Ваш кофе буна остаётся горячим, пока мы ждём.',
    resumeRun: 'Продолжить',
    restart: 'Заново',
    mainMenu: 'Главное меню',
    runEnded: 'Забег окончен',
    newPersonalBest: 'НОВЫЙ ЛИЧНЫЙ РЕКОРД!',
    bunaSpilled: 'БУНА ПРОЛИТ!',
    finalScore: 'Итоговый счёт',
    missionsCompleted: 'Миссии выполнены!',
    setComplete: 'Набор завершён!',
    syncSaving: 'Отправка результата в таблицу лидеров...',
    syncSaved: 'Сохранено в облаке и таблице лидеров!',
    syncError: 'Сохранено локально (повторим синхронизацию позже).',
    personalBest: 'Личный рекорд',
    signInToPostScore: 'Войдите через Telegram, чтобы опубликовать результат',
    runAgain: 'Бежать снова',
    menu: 'Меню',
    missionsTitle: 'МИССИИ',
    multiplierLevel: 'Уровень множителя',
    setLabel: 'Набор',
    setReward: 'Награда за набор',
    finishAllMissions: 'Выполните все 3 миссии в этом наборе',
    completedLabel: 'Выполнено',
    leaderboardTitle: 'ТАБЛИЦА ЛИДЕРОВ',
    leaderboardSub: 'Онлайн-рейтинг · Ваш рекорд: {score}',
    signInToSync: 'Войдите через Telegram, чтобы отправлять забеги и сохранять свой прогресс.',
    signIn: 'Войти',
    loadingRankings: 'Загрузка рейтинга...',
    noOnlineRuns: 'Онлайн-результатов пока нет. Войдите через Telegram и станьте первым!',
    settingsTitle: 'НАСТРОЙКИ',
    languageLabel: 'Язык',
    masterAudio: 'Общий звук',
    active: 'Вкл',
    muted: 'Выкл',
    spatialSfxVolume: 'Громкость эффектов',
    soundtrackSlotTitle: 'Слот саундтрека Buna Bolt',
    soundtrackSlotHint: 'Загрузите аудиофайл (.mp3, .ogg, .wav) или подключите через',
    selectSoundtrackFile: 'Выбрать аудиофайл',
    pasteSoundtrackUrl: 'Или вставьте URL аудио...',
    load: 'Загрузить',
    remove: 'Удалить',
    musicVolume: 'Громкость музыки',
    progressAndData: 'Прогресс и данные',
    resetWarningBody: 'Сбросить все Сини, Рекебот, рекорды, миссии и открытых бегунов.',
    resetAllProgress: 'Сбросить прогресс',
    resetConfirmPrompt: 'Вы уверены? Это безвозвратно удалит ваш прогресс.',
    confirmReset: 'Подтвердить сброс',
    resetting: 'Сброс...',
    resetSuccess: 'Весь прогресс сброшен.',
    resetFailed: 'Ошибка сброса. Попробуйте снова.',
    meTitle: 'Я',
    swipeHint: 'Свайп влево/вправо',
    swipeToBrowse: '← Листайте ({current}/{total}) →',
    needMoreSini: 'Нужно ещё {count} Сини',
    select: 'Выбрать',
    unlockPrompt: 'Открыть {name} ({tag}) за {cost} Сини?',
    remainingBalance: 'Остаток после покупки: {balance} Сини',
    confirmPurchase: 'Подтвердить покупку',
    telegramSignInTitle: 'ВХОД ЧЕРЕЗ TELEGRAM',
    botConfig: 'Настройка бота',
    tryAgain: 'Повторить',
    tabCharacters: 'Персонажи',
    tabPowerUps: 'Усиления',
    tabSurpriseBox: 'Сюрприз-бокс',
    levelLabel: 'Ур. {lvl}',
    maxLevel: 'МАКС',
    upgrade: 'Улучшить',
    openSurpriseBox: 'Открыть бокс (300 Сини)',
    opening: 'Открытие...',
    claim: 'Забрать',
    openAnother: 'Открыть ещё',
    surpriseBoxHint: 'Содержит 1–3 Рекебота или 300–1 000 Сини!',
    buy: 'Купить',
    shopTitle: 'Магазин Stars',
    siniPacks: 'Наборы Сини',
    rekebotPacks: 'Наборы Рекеботов',
    upgradePrompt: 'Улучшить {name} до ур. {level} (+5s) за {cost} {currency}?',
    remainingCurrencyBalance: 'Остаток после покупки: {balance} {currency}',
    notEnoughCurrencyTitle: 'Недостаточно {currency}',
    notEnoughCurrencyBody: 'Не хватает ещё {missing} {currency}, чтобы получить {item}. Загляните в магазин!',
    needMoreCurrency: 'Нужно ещё {count} {currency}',
  },
  zh: {
    settings: '设置',
    telegram: 'Telegram',
    sini: '西尼杯',
    rekebot: '咖啡架',
    rekebots: '咖啡架',
    highScore: '最高分',
    multiplier: '倍率',
    runNow: '立即开跑',
    me: '我',
    missions: '任务',
    leaders: '排行榜',
    controlsHint: '← → / 滑动换道 · ↑ 跳跃 · ↓ 滑铲 · P 暂停',
    close: '关闭',
    cancel: '取消',
    retry: '重试',
    completed: '已完成',
    tapToContinue: '点击继续',
    tipLabel: '提示',
    score: '分数',
    distance: '距离',
    missionComplete: '任务完成',
    muteAudio: '静音',
    unmuteAudio: '取消静音',
    pauseGame: '暂停游戏',
    paused: '已暂停',
    pausedSub: '我们等你的时候，布纳咖啡一直热着。',
    resumeRun: '继续奔跑',
    restart: '重新开始',
    mainMenu: '主菜单',
    runEnded: '本局结束',
    newPersonalBest: '刷新个人纪录！',
    bunaSpilled: '咖啡洒啦！',
    finalScore: '最终得分',
    missionsCompleted: '完成任务！',
    setComplete: '整组完成！',
    syncSaving: '正在同步至全球排行榜...',
    syncSaved: '已同步至云端与全球排行榜！',
    syncError: '已保存在本地（稍后重试同步）。',
    personalBest: '个人最佳',
    signInToPostScore: '使用 Telegram 登录以上传全球成绩',
    runAgain: '再来一局',
    menu: '菜单',
    missionsTitle: '任务',
    multiplierLevel: '倍率等级',
    setLabel: '组',
    setReward: '整组奖励',
    finishAllMissions: '完成本组全部 3 个任务',
    completedLabel: '已完成',
    leaderboardTitle: '全球排行榜',
    leaderboardSub: '认证在线排行 · 你的最高分：{score}',
    signInToSync: '登录 Telegram 以提交成绩并同步你的进度。',
    signIn: '登录',
    loadingRankings: '正在加载全球排行...',
    noOnlineRuns: '暂无在线记录。使用 Telegram 登录，创下第一个纪录！',
    settingsTitle: '设置',
    languageLabel: '语言',
    masterAudio: '主音量',
    active: '开启',
    muted: '静音',
    spatialSfxVolume: '音效音量',
    soundtrackSlotTitle: 'Buna Bolt 原声音乐槽',
    soundtrackSlotHint: '加载你的背景音乐 (.mp3, .ogg, .wav) 或通过以下接口挂载：',
    selectSoundtrackFile: '选择音乐文件',
    pasteSoundtrackUrl: '或粘贴音频链接...',
    load: '加载',
    remove: '移除',
    musicVolume: '音乐音量',
    progressAndData: '进度与数据',
    resetWarningBody: '将所有西尼杯、咖啡架、最高分、任务和已解锁角色重置为初始状态。',
    resetAllProgress: '重置所有进度',
    resetConfirmPrompt: '确定吗？这将永久清除你的存档进度。',
    confirmReset: '确认重置',
    resetting: '重置中...',
    resetSuccess: '所有进度已重置。',
    resetFailed: '重置失败，请重试。',
    meTitle: '我',
    swipeHint: '左右滑动切换',
    swipeToBrowse: '← 滑动浏览 ({current}/{total}) →',
    needMoreSini: '还差 {count} 个西尼杯',
    select: '选择',
    unlockPrompt: '花费 {cost} 个西尼杯解锁 {name} ({tag})？',
    remainingBalance: '购买后剩余：{balance} 个西尼杯',
    confirmPurchase: '确认购买',
    telegramSignInTitle: 'TELEGRAM 登录',
    botConfig: '机器人配置',
    tryAgain: '重试',
    tabCharacters: '角色',
    tabPowerUps: '道具强化',
    tabSurpriseBox: '惊喜宝箱',
    levelLabel: '{lvl} 级',
    maxLevel: '最高级',
    upgrade: '升级',
    openSurpriseBox: '开启宝箱 (300 西尼)',
    opening: '开启中...',
    claim: '领取奖励',
    openAnother: '再开一个',
    surpriseBoxHint: '内含 1–3 个雷克博或 300–1000 个西尼！',
    buy: '购买',
    shopTitle: '星星商店',
    siniPacks: '西尼礼包',
    rekebotPacks: '雷克博礼包',
    upgradePrompt: '花费 {cost} {currency} 将 {name} 升至 {level} 级 (+5s)？',
    remainingCurrencyBalance: '购买后剩余：{balance} {currency}',
    notEnoughCurrencyTitle: '{currency}不足',
    notEnoughCurrencyBody: '还差 {missing} {currency} 即可获得 {item}。前往商店补充吧！',
    needMoreCurrency: '还差 {count} {currency}',
  },
  ar: {
    settings: 'الإعدادات',
    telegram: 'تيليجرام',
    sini: 'سيني',
    rekebot: 'ركبوت',
    rekebots: 'ركبوت',
    highScore: 'أعلى نتيجة',
    multiplier: 'المضاعف',
    runNow: 'اركض الآن',
    me: 'أنا',
    missions: 'المهام',
    leaders: 'المتصدرون',
    controlsHint: '← → / اسحب للمسار · ↑ قفز · ↓ انزلاق · P إيقاف',
    close: 'إغلاق',
    cancel: 'إلغاء',
    retry: 'إعادة المحاولة',
    completed: 'مكتملة',
    tapToContinue: 'اضغط للمتابعة',
    tipLabel: 'نصيحة',
    score: 'النقاط',
    distance: 'المسافة',
    missionComplete: 'اكتملت المهمة',
    muteAudio: 'كتم الصوت',
    unmuteAudio: 'تشغيل الصوت',
    pauseGame: 'إيقاف مؤقت',
    paused: 'متوقف',
    pausedSub: 'قهوتك البونا تبقى ساخنة بينما ننتظر.',
    resumeRun: 'متابعة الركض',
    restart: 'إعادة التشغيل',
    mainMenu: 'القائمة الرئيسية',
    runEnded: 'انتهت الجولة',
    newPersonalBest: 'رقم قياسي جديد!',
    bunaSpilled: 'انكسرت القهوة!',
    finalScore: 'النتيجة النهائية',
    missionsCompleted: 'مهام مكتملة!',
    setComplete: 'اكتملت المجموعة!',
    syncSaving: 'جارٍ المزامنة مع لوحة المتصدرين...',
    syncSaved: 'تم الحفظ في السحابة ولوحة المتصدرين!',
    syncError: 'تم الحفظ محلياً (ستتم المزامنة لاحقاً).',
    personalBest: 'أفضل نتيجة',
    signInToPostScore: 'سجّل الدخول عبر تيليجرام لنشر نتيجتك عالمياً',
    runAgain: 'اركض مجدداً',
    menu: 'القائمة',
    missionsTitle: 'المهام',
    multiplierLevel: 'مستوى المضاعف',
    setLabel: 'المجموعة',
    setReward: 'مكافأة المجموعة',
    finishAllMissions: 'أكمل جميع المهام الثلاث في هذه المجموعة',
    completedLabel: 'مكتملة',
    leaderboardTitle: 'لوحة المتصدرين',
    leaderboardSub: 'منافسة موثّقة · أفضل نتيجة لك: {score}',
    signInToSync: 'سجّل الدخول عبر تيليجرام لإرسال جولاتك ومزامنة تقدمك.',
    signIn: 'دخول',
    loadingRankings: 'جارٍ تحميل الترتيب العالمي...',
    noOnlineRuns: 'لا توجد جولات بعد. سجّل الدخول عبر تيليجرام وحقق أول رقم قياسي!',
    settingsTitle: 'الإعدادات',
    languageLabel: 'اللغة',
    masterAudio: 'الصوت الرئيسي',
    active: 'مفعّل',
    muted: 'مكتوم',
    spatialSfxVolume: 'مستوى المؤثرات',
    soundtrackSlotTitle: 'موسيقى Buna Bolt الرسمية',
    soundtrackSlotHint: 'حمّل ملف الصوت (.mp3, .ogg, .wav) أو اربطه عبر',
    selectSoundtrackFile: 'اختر ملف الموسيقى',
    pasteSoundtrackUrl: 'أو الصق رابط الصوت...',
    load: 'تحميل',
    remove: 'إزالة',
    musicVolume: 'مستوى الموسيقى',
    progressAndData: 'التقدم والبيانات',
    resetWarningBody: 'إعادة ضبط جميع السيني والركبوت والنتائج والمهام والعدّائين إلى البداية.',
    resetAllProgress: 'إعادة ضبط التقدم',
    resetConfirmPrompt: 'هل أنت متأكد؟ سيؤدي هذا إلى مسح تقدمك نهائياً.',
    confirmReset: 'تأكيد المسح',
    resetting: 'جارٍ المسح...',
    resetSuccess: 'تمت إعادة ضبط كل التقدم.',
    resetFailed: 'فشلت إعادة الضبط. حاول مرة أخرى.',
    meTitle: 'أنا',
    swipeHint: 'اسحب يميناً/يساراً',
    swipeToBrowse: '← اسحب للتصفح ({current}/{total}) →',
    needMoreSini: 'تحتاج {count} سيني إضافي',
    select: 'اختيار',
    unlockPrompt: 'فتح {name} ({tag}) مقابل {cost} سيني؟',
    remainingBalance: 'الرصيد المتبقي بعد الشراء: {balance} سيني',
    confirmPurchase: 'تأكيد الشراء',
    telegramSignInTitle: 'تسجيل دخول تيليجرام',
    botConfig: 'إعداد البوت',
    tryAgain: 'حاول مرة أخرى',
    tabCharacters: 'الشخصيات',
    tabPowerUps: 'التعزيزات',
    tabSurpriseBox: 'صندوق المفاجآت',
    levelLabel: 'مستوى {lvl}',
    maxLevel: 'أقصى',
    upgrade: 'ترقية',
    openSurpriseBox: 'فتح الصندوق (300 سيني)',
    opening: 'جارٍ الفتح...',
    claim: 'استلام الهدية',
    openAnother: 'فتح صندوق آخر',
    surpriseBoxHint: 'يحتوي على 1-3 ريكيبوت أو 300-1000 سيني!',
    buy: 'شراء',
    shopTitle: 'متجر النجوم',
    siniPacks: 'باقات سيني',
    rekebotPacks: 'باقات ريكيبوت',
    upgradePrompt: 'ترقية {name} إلى المستوى {level} (+5s) مقابل {cost} {currency}؟',
    remainingCurrencyBalance: 'الرصيد المتبقي بعد الشراء: {balance} {currency}',
    notEnoughCurrencyTitle: 'لا يوجد {currency} كافٍ',
    notEnoughCurrencyBody: 'تحتاج {missing} {currency} إضافية للحصول على {item}. زر المتجر للشحن!',
    needMoreCurrency: 'تحتاج {count} {currency} إضافي',
  },
};

export function loadSavedLanguage(): LanguageCode {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && saved in TRANSLATIONS) {
      return saved as LanguageCode;
    }
  } catch {
    // Ignore storage errors
  }
  return 'en';
}

export function saveLanguage(lang: LanguageCode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}

export function getLanguageMeta(lang: LanguageCode): LanguageOption {
  return LANGUAGE_OPTIONS.find((o) => o.code === lang) ?? LANGUAGE_OPTIONS[0];
}

export function formatText(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`,
  );
}
