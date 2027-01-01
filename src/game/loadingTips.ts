import {
  BUNA_BOLT_LANG_STORAGE_KEY,
  LANGUAGE_STORAGE_KEY,
} from './i18n.ts';

export type TipCategory = 'banter' | 'mechanics';
export type SupportedTipLanguage = 'en' | 'am' | 'es';

export interface LocalizedTipContent {
  title: string;
  body: string;
}

export interface LocalizedTipDefinition {
  id: string;
  category: TipCategory;
  translations: Record<SupportedTipLanguage, LocalizedTipContent>;
}

export const LOADING_TIPS: readonly LocalizedTipDefinition[] = [
  {
    id: 'mamaseya_cardio',
    category: 'banter',
    translations: {
      en: {
        title: 'Cardio Check',
        body: "Auntie's mamaseya has better cardio than your last three runs.",
      },
      am: {
        title: 'የካርዲዮ ፍተሻ',
        body: 'የአክስቴ ማማሰያ ካለፉት ሶስት ሩጫዎችህ የተሻለ ካርዲዮ አለው።',
      },
      es: {
        title: 'Revisión de Cardio',
        body: 'El mamaseya de la tía tiene mejor cardio que tus últimas tres carreras.',
      },
    },
  },
  {
    id: 'unopened_agelgel',
    category: 'banter',
    translations: {
      en: {
        title: 'Pavement Donation',
        body: "Pro tip: don't leave unopened Agelgels behind on Game Over unless you enjoy donating to the pavement.",
      },
      am: {
        title: 'የአስፋልት ስጦታ',
        body: 'ጥብቅ ምክር፡ አገልግልን ጨዋታ ሲያልቅ ሳትከፍተው አትተወው፤ ለአስፋልቱ ስጦታ ካልፈለግክ በስተቀር!',
      },
      es: {
        title: 'Donación al Asfalto',
        body: 'Consejo pro: abre tus Agelgels al terminar la carrera, a menos que quieras donárselos al asfalto.',
      },
    },
  },
  {
    id: 'milestone_speed',
    category: 'banter',
    translations: {
      en: {
        title: 'Milestone Truth',
        body: 'Every 1000m gets faster. Your excuses do not.',
      },
      am: {
        title: 'የፍጥነት ሀቅ',
        body: 'በየ1000 ሜትሩ ፍጥነቱ ይጨምራል። ሰበቦችህ ግን አይፈጥኑም።',
      },
      es: {
        title: 'Verdad del Hito',
        body: 'Cada 1000 metros el ritmo acelera. Tus excusas no.',
      },
    },
  },
  {
    id: 'zero_spill',
    category: 'banter',
    translations: {
      en: {
        title: 'Dignity Defense',
        body: 'Zero coffee spilled in the kitchen heist—try not to spill your dignity on lane two.',
      },
      am: {
        title: 'ክብርህን ጠብቅ',
        body: 'ከማብሰያው ሲወጣ አንዲት ጠብታ ቡና አልፈሰሰችም—በሁለተኛው መስመር ላይ ክብረ-ነክህን እንዳታፈሰው!',
      },
      es: {
        title: 'Defiende tu Dignidad',
        body: 'Cero café derramado al escapar de la cocina; intenta no derramar tu dignidad en el carril dos.',
      },
    },
  },
  {
    id: 'save_me_math',
    category: 'mechanics',
    translations: {
      en: {
        title: 'Save Me! Math',
        body: 'Save Me! doubles every time: 1, 2, 4, 8, 16. Yes, math is also chasing you.',
      },
      am: {
        title: 'የአድነኝ ሂሳብ',
        body: "የ'አድነኝ' ረከቦት በየጊዜው እጥፍ ይሆናል፡ 1፣ 2፣ 4፣ 8፣ 16። አዎ፣ ሂሳቡም ያባርርሃል!",
      },
      es: {
        title: 'Matemática de ¡Sálvame!',
        body: '¡Sálvame! se duplica cada vez: 1, 2, 4, 8, 16. Sí, las matemáticas también te persiguen.',
      },
    },
  },
  {
    id: 'overhead_arch_slide',
    category: 'mechanics',
    translations: {
      en: {
        title: 'Woven Arch Slide',
        body: 'See a woven arch? Swipe down to slide or roll right underneath before Auntie catches up.',
      },
      am: {
        title: 'የተሸመነ ቅስት መንሸራተት',
        body: 'የተሸመነ ቅስት አየህ? አክስቴ ሳትደርስብህ ወደ ታች በማንሸራተት ከስሩ ተንሸራተህ እለፍ።',
      },
      es: {
        title: 'Deslizamiento bajo Arcos',
        body: '¿Ves un arco tejido? Desliza abajo para pasar agachado o rodar antes de que la tía te alcance.',
      },
    },
  },
  {
    id: 'bajaj_unjumpable',
    category: 'banter',
    translations: {
      en: {
        title: 'Bajaj Physics',
        body: 'Do not attempt to jump over a parked Bajaj. The laws of Addis physics will not negotiate.',
      },
      am: {
        title: 'የባጃጅ ፊዚክስ',
        body: 'የቆመ ባጃጅን ለመዝለል እንዳትሞክር። የአዲስ አበባ ፊዚክስ ህጎች ድርድር አያውቁም!',
      },
      es: {
        title: 'Física de Bajaj',
        body: 'No intentes saltar un Bajaj estacionado. Las leyes de la física de Addis no negocian.',
      },
    },
  },
  {
    id: 'jebena_nitro_ghost',
    category: 'mechanics',
    translations: {
      en: {
        title: 'Nitro Ghost Mode',
        body: 'Jebena Nitro lets you blaze ahead and phase right through obstacles untouched.',
      },
      am: {
        title: 'የናይትሮ ጋሻ',
        body: 'የጀበና ናይትሮ ወደፊት እያበረረ ከእንቅፋቶች ጋር ሳትጋጭ እንድታልፍ ያደርግሃል።',
      },
      es: {
        title: 'Modo Fantasma Nitro',
        body: 'El Nitro de Jebena te hace volar e ignorar colisiones con cualquier obstáculo.',
      },
    },
  },
  {
    id: 'sefed_shield_break',
    category: 'mechanics',
    translations: {
      en: {
        title: 'Sefed Armor',
        body: 'Sefed (ሰፌድ) absorbs one hard hit—giving you a second chance without losing momentum.',
      },
      am: {
        title: 'የሰፌድ ጋሻ',
        body: 'ሰፌድ አንድ ከባድ ግጭትን ይከላከላል—ፍጥነትህን ሳታጣ ሁለተኛ ዕድል ይሰጥሃል።',
      },
      es: {
        title: 'Armadura Sefed',
        body: 'El Sefed (ሰፌድ) absorbe un impacto fuerte y te da una segunda oportunidad sin frenarte.',
      },
    },
  },
  {
    id: 'buna_magnet_sini',
    category: 'mechanics',
    translations: {
      en: {
        title: 'Tena Adam Vacuum',
        body: 'Magnet Tena Adam vacuums up nearby ሲኒ and floating Rekebots across all three lanes.',
      },
      am: {
        title: 'የጤና አዳም ማግኔት',
        body: 'ጤና አዳም ማግኔት በሦስቱም መስመሮች ያሉ ሲኒዎችን እና ረከቦቶችን ወደ አንተ ይስባል።',
      },
      es: {
        title: 'Aspiradora Tena Adam',
        body: 'El Imán Tena Adam aspira tazas de ሲኒ y Rekebots flotantes en los tres carriles.',
      },
    },
  },
  {
    id: 'lane_buffer_reversal',
    category: 'mechanics',
    translations: {
      en: {
        title: 'Feint Snap',
        body: 'Changed your mind mid-cut? Double-tap the opposite lane to perform a quick feint snap.',
      },
      am: {
        title: 'ቅልጥፍና ቅየራ',
        body: 'በመስመር ቅየራ መሃል ሃሳብህ ተቀየረ? ወደ ተቃራኒው አቅጣጫ ፈጠን ብለህ በመንካት አቅጣጫህን አስመልስ።',
      },
      es: {
        title: 'Quiebre Rápido',
        body: '¿Cambiaste de opinión al esquivar? Toca rápido el carril contrario para corregir el quiebre.',
      },
    },
  },
  {
    id: 'lobby_blushing',
    category: 'banter',
    translations: {
      en: {
        title: 'Lobby Eskista',
        body: "Tapping your runner in the lobby makes them blush with eskista shoulders. It won't help your score though.",
      },
      am: {
        title: 'የሎቢ እስክስታ',
        body: 'በሎቢው ሯጭህን መንካት የእስክስታ ትከሻና የሀፍረት ፈገግታ ያስነሳል፤ ነጥብህን ግን አይጨምርልህም!',
      },
      es: {
        title: 'Eskista en el Lobby',
        body: 'Tocar a tu corredor en el lobby hace que baile eskista avergonzado. Aunque eso no mejorará tu puntuación.',
      },
    },
  },
  {
    id: 'high_speed_swerves',
    category: 'mechanics',
    translations: {
      en: {
        title: 'Dynamic Swerve',
        body: 'At high speed, lane dodges transition into crisp swerves with subtle camera bank assist.',
      },
      am: {
        title: 'ፈጣን ዝንባሌ',
        body: 'በከፍተኛ ፍጥነት የመስመር ሽግግር በደመቀ ዝንባሌና በካሜራ ቅኝት ይካሄዳል።',
      },
      es: {
        title: 'Quiebre Dinámico',
        body: 'A gran velocidad, los cambios de carril se convierten en quiebres ágiles con sutil inclinación de cámara.',
      },
    },
  },
  {
    id: 'auntie_stumble_threat',
    category: 'banter',
    translations: {
      en: {
        title: 'Footwork Warning',
        body: 'Stumbling without a shield brings Auntie charging right to your shoulder. Keep your feet clean.',
      },
      am: {
        title: 'የእግር ጥንቃቄ',
        body: 'ያለ ሰፌድ መደናቀፍ አክስቴን በቁጣ ወደ ኋላህ ያመጣባታል፤ እግርህን በጥንቃቄ አንሳ!',
      },
      es: {
        title: 'Aviso de Pasos',
        body: 'Tropezar sin escudo hace que la tía te respire en la nuca al instante. Mantén el paso limpio.',
      },
    },
  },
];

export function normalizeTipLanguage(raw?: string | null): SupportedTipLanguage | null {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'am' || clean.startsWith('am-') || clean.startsWith('am_') || clean === 'amh') {
    return 'am';
  }
  if (clean === 'es' || clean.startsWith('es-') || clean.startsWith('es_') || clean === 'esp' || clean === 'spa') {
    return 'es';
  }
  if (clean === 'en' || clean.startsWith('en-') || clean.startsWith('en_') || clean === 'eng') {
    return 'en';
  }
  return null;
}

export function getTelegramClientLanguageCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const tg = (window as unknown as {
      Telegram?: {
        WebApp?: {
          initDataUnsafe?: {
            user?: {
              language_code?: string;
            };
          };
          initData?: string;
        };
      };
    })?.Telegram?.WebApp;

    const fromUnsafe = tg?.initDataUnsafe?.user?.language_code;
    if (typeof fromUnsafe === 'string' && fromUnsafe.trim()) {
      return fromUnsafe.trim();
    }

    const rawInitData = tg?.initData;
    if (typeof rawInitData === 'string' && rawInitData.includes('user=')) {
      const params = new URLSearchParams(rawInitData);
      const userJson = params.get('user');
      if (userJson) {
        const parsed = JSON.parse(userJson) as { language_code?: string };
        if (typeof parsed.language_code === 'string' && parsed.language_code.trim()) {
          return parsed.language_code.trim();
        }
      }
    }
  } catch {
    // Ignore context access errors in sandboxed environments
  }
  return null;
}

export function getStoredExplicitLanguage(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const primary = window.localStorage.getItem(BUNA_BOLT_LANG_STORAGE_KEY);
    if (primary && primary.trim()) return primary.trim();
    const legacy = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (legacy && legacy.trim()) return legacy.trim();
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function resolveTipLanguage(params?: {
  explicitLanguage?: string | null;
  profileLanguage?: string | null;
  telegramLanguage?: string | null;
}): SupportedTipLanguage {
  // 1. Explicit player setting
  const explicit =
    params?.explicitLanguage !== undefined
      ? params.explicitLanguage
      : getStoredExplicitLanguage();
  const normalizedExplicit = normalizeTipLanguage(explicit);
  if (normalizedExplicit) return normalizedExplicit;

  // 2. Synced account profile setting
  const normalizedProfile = normalizeTipLanguage(params?.profileLanguage);
  if (normalizedProfile) return normalizedProfile;

  // 3. Telegram Mini App user.language_code
  const tgLang =
    params?.telegramLanguage !== undefined
      ? params.telegramLanguage
      : getTelegramClientLanguageCode();
  const normalizedTg = normalizeTipLanguage(tgLang);
  if (normalizedTg) return normalizedTg;

  // 4. Default fallback to English for any other language
  return 'en';
}

export function getLocalizedTip(
  tip: LocalizedTipDefinition,
  language: SupportedTipLanguage,
): LocalizedTipContent {
  const match = tip.translations[language];
  if (match) return match;
  return tip.translations.en;
}

export function shuffleDeck(count: number, rng: () => number = Math.random): number[] {
  const deck = Array.from({ length: count }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export class LoadingTipCycler {
  private readonly tips: readonly LocalizedTipDefinition[];
  private readonly rng: () => number;
  private deck: number[] = [];
  private lastIndex: number | null = null;

  constructor(
    tips: readonly LocalizedTipDefinition[] = LOADING_TIPS,
    rng: () => number = Math.random,
  ) {
    this.tips = tips.length > 0 ? tips : LOADING_TIPS;
    this.rng = rng;
    this.replenish();
  }

  private replenish(): void {
    const fresh = shuffleDeck(this.tips.length, this.rng);
    // If the first item of the new deck matches the last item served, swap it to guarantee no back-to-back repeats
    if (this.lastIndex !== null && fresh.length > 1 && fresh[0] === this.lastIndex) {
      const swapIdx = fresh.length - 1;
      const tmp = fresh[0];
      fresh[0] = fresh[swapIdx];
      fresh[swapIdx] = tmp;
    }
    this.deck = fresh;
  }

  public next(): LocalizedTipDefinition {
    if (this.deck.length === 0) {
      this.replenish();
    }
    const idx = this.deck.shift() ?? 0;
    this.lastIndex = idx;
    return this.tips[idx] ?? this.tips[0];
  }

  public peek(): LocalizedTipDefinition {
    if (this.deck.length === 0) {
      this.replenish();
    }
    const idx = this.deck[0] ?? 0;
    return this.tips[idx] ?? this.tips[0];
  }

  public reset(): void {
    this.lastIndex = null;
    this.replenish();
  }

  public getRemainingInDeck(): number {
    return this.deck.length;
  }
}

export const globalLoadingTipCycler = new LoadingTipCycler();
