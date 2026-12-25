export interface CountryDialCodeTemplate {
  iso: string;
  name: string;
  flag: string;
  dialCode: string; // digits only, e.g. '251'
  placeholder: string; // subscriber format example, e.g. '9XX XXX XXX'
  maskGroups: readonly number[]; // digit group sizes, e.g. [3, 3, 3]
  minDigits: number;
  maxDigits: number;
  parenthesesFirst?: boolean; // e.g. (XXX) XXX-XXXX
  hyphenLast?: boolean; // e.g. (XXX) XXX-XXXX
  stripLeadingZero?: boolean; // true when domestic typing begins with 0
}

interface RawCountryEntry {
  readonly iso: string;
  readonly name: string;
  readonly dialCode: string;
  readonly placeholder?: string;
  readonly maskGroups?: readonly number[];
  readonly minDigits?: number;
  readonly maxDigits?: number;
  readonly parenthesesFirst?: boolean;
  readonly hyphenLast?: boolean;
  readonly stripLeadingZero?: boolean;
}

const DEFAULT_FALLBACK_GROUPS: readonly number[] = [3, 3, 4, 5];
const DEFAULT_FALLBACK_PLACEHOLDER = 'XXX XXX XXXX';

export function isoCodeToFlagEmoji(iso: string): string {
  const clean = iso.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return '🌍';
  const base = 0x1f1e6;
  const first = clean.charCodeAt(0) - 65 + base;
  const second = clean.charCodeAt(1) - 65 + base;
  return String.fromCodePoint(first, second);
}

/**
 * Authoritative ISO-3166-1 + ITU-T E.164 international calling code catalog
 * covering 235+ countries and territories.
 * Ethiopia (+251) is always pinned at index 0; all other entries are sorted A–Z.
 */
const RAW_COUNTRY_ENTRIES: readonly RawCountryEntry[] = [
  // Featured default — Ethiopia (pinned first)
  {
    iso: 'ET',
    name: 'Ethiopia',
    dialCode: '251',
    placeholder: '9XX XXX XXX',
    maskGroups: [3, 3, 3],
    minDigits: 9,
    maxDigits: 9,
    stripLeadingZero: true,
  },

  // Alphabetical ISO-3166-1 countries & territories
  { iso: 'AF', name: 'Afghanistan', dialCode: '93', placeholder: '7X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'AX', name: 'Åland Islands', dialCode: '358', stripLeadingZero: true },
  { iso: 'AL', name: 'Albania', dialCode: '355', placeholder: '6X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'DZ', name: 'Algeria', dialCode: '213', placeholder: '5XX XX XX XX', maskGroups: [3, 2, 2, 2], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'AS', name: 'American Samoa', dialCode: '1', placeholder: '(684) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'AD', name: 'Andorra', dialCode: '376', placeholder: 'XXX XXX', maskGroups: [3, 3], minDigits: 6, maxDigits: 9 },
  { iso: 'AO', name: 'Angola', dialCode: '244', placeholder: '9XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9 },
  { iso: 'AI', name: 'Anguilla', dialCode: '1', placeholder: '(264) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'AG', name: 'Antigua and Barbuda', dialCode: '1', placeholder: '(268) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'AR', name: 'Argentina', dialCode: '54', placeholder: '9 11 XXXX XXXX', maskGroups: [1, 2, 4, 4], minDigits: 10, maxDigits: 11, stripLeadingZero: true },
  { iso: 'AM', name: 'Armenia', dialCode: '374', placeholder: 'XX XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso: 'AW', name: 'Aruba', dialCode: '297', placeholder: 'XXX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 7 },
  { iso: 'AU', name: 'Australia', dialCode: '61', placeholder: '4XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'AT', name: 'Austria', dialCode: '43', placeholder: '6XX XXXXXXX', maskGroups: [3, 7], minDigits: 8, maxDigits: 13, stripLeadingZero: true },
  { iso: 'AZ', name: 'Azerbaijan', dialCode: '994', placeholder: 'XX XXX XX XX', maskGroups: [2, 3, 2, 2], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'BS', name: 'Bahamas', dialCode: '1', placeholder: '(242) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'BH', name: 'Bahrain', dialCode: '973', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'BD', name: 'Bangladesh', dialCode: '880', placeholder: '1XXX XXXXXX', maskGroups: [4, 6], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'BB', name: 'Barbados', dialCode: '1', placeholder: '(246) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'BY', name: 'Belarus', dialCode: '375', placeholder: 'XX XXX XX XX', maskGroups: [2, 3, 2, 2], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'BE', name: 'Belgium', dialCode: '32', placeholder: '4XX XX XX XX', maskGroups: [3, 2, 2, 2], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'BZ', name: 'Belize', dialCode: '501', placeholder: 'XXX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 7 },
  { iso: 'BJ', name: 'Benin', dialCode: '229', placeholder: 'XX XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 10 },
  { iso: 'BM', name: 'Bermuda', dialCode: '1', placeholder: '(441) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'BT', name: 'Bhutan', dialCode: '975', placeholder: '17 XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 7, maxDigits: 8 },
  { iso: 'BO', name: 'Bolivia', dialCode: '591', placeholder: '7XXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'BQ', name: 'Bonaire, Sint Eustatius and Saba', dialCode: '599', minDigits: 7, maxDigits: 7 },
  { iso: 'BA', name: 'Bosnia and Herzegovina', dialCode: '387', placeholder: '6X XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'BW', name: 'Botswana', dialCode: '267', placeholder: '7X XXX XXX', maskGroups: [2, 3, 3], minDigits: 7, maxDigits: 8 },
  { iso: 'BR', name: 'Brazil', dialCode: '55', placeholder: 'XX 9XXXX XXXX', maskGroups: [2, 5, 4], minDigits: 10, maxDigits: 11, stripLeadingZero: true },
  { iso: 'IO', name: 'British Indian Ocean Territory', dialCode: '246', minDigits: 7, maxDigits: 7 },
  { iso: 'VG', name: 'British Virgin Islands', dialCode: '1', placeholder: '(284) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'BN', name: 'Brunei', dialCode: '673', placeholder: 'XXX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 7 },
  { iso: 'BG', name: 'Bulgaria', dialCode: '359', placeholder: '8X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'BF', name: 'Burkina Faso', dialCode: '226', placeholder: 'XX XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 8 },
  { iso: 'BI', name: 'Burundi', dialCode: '257', placeholder: '79 XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 8 },
  { iso: 'CV', name: 'Cabo Verde', dialCode: '238', placeholder: 'XXX XX XX', maskGroups: [3, 2, 2], minDigits: 7, maxDigits: 7 },
  { iso: 'KH', name: 'Cambodia', dialCode: '855', placeholder: 'XX XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'CM', name: 'Cameroon', dialCode: '237', placeholder: '6 XX XX XX XX', maskGroups: [1, 2, 2, 2, 2], minDigits: 8, maxDigits: 9 },
  { iso: 'CA', name: 'Canada', dialCode: '1', placeholder: '(XXX) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'KY', name: 'Cayman Islands', dialCode: '1', placeholder: '(345) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'CF', name: 'Central African Republic', dialCode: '236', placeholder: '7X XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 8 },
  { iso: 'TD', name: 'Chad', dialCode: '235', placeholder: '6X XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 8 },
  { iso: 'CL', name: 'Chile', dialCode: '56', placeholder: '9 XXXX XXXX', maskGroups: [1, 4, 4], minDigits: 9, maxDigits: 9 },
  { iso: 'CN', name: 'China', dialCode: '86', placeholder: '1XX XXXX XXXX', maskGroups: [3, 4, 4], minDigits: 11, maxDigits: 11 },
  { iso: 'CX', name: 'Christmas Island', dialCode: '61', minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'CC', name: 'Cocos (Keeling) Islands', dialCode: '61', minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'CO', name: 'Colombia', dialCode: '57', placeholder: '3XX XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10 },
  { iso: 'KM', name: 'Comoros', dialCode: '269', placeholder: '3XX XX XX', maskGroups: [3, 2, 2], minDigits: 7, maxDigits: 7 },
  { iso: 'CG', name: 'Congo', dialCode: '242', placeholder: '06 XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9 },
  { iso: 'CD', name: 'Congo (DRC)', dialCode: '243', placeholder: '9XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'CK', name: 'Cook Islands', dialCode: '682', minDigits: 5, maxDigits: 5 },
  { iso: 'CR', name: 'Costa Rica', dialCode: '506', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'CI', name: "Côte d'Ivoire", dialCode: '225', placeholder: '07 XX XX XX XX', maskGroups: [2, 2, 2, 2, 2], minDigits: 8, maxDigits: 10 },
  { iso: 'HR', name: 'Croatia', dialCode: '385', placeholder: '9X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'CU', name: 'Cuba', dialCode: '53', placeholder: '5 XXX XXXX', maskGroups: [1, 3, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'CW', name: 'Curaçao', dialCode: '599', minDigits: 7, maxDigits: 8 },
  { iso: 'CY', name: 'Cyprus', dialCode: '357', placeholder: '9X XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 8 },
  { iso: 'CZ', name: 'Czechia', dialCode: '420', placeholder: 'XXX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9 },
  { iso: 'DK', name: 'Denmark', dialCode: '45', placeholder: 'XX XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 8 },
  { iso: 'DJ', name: 'Djibouti', dialCode: '253', placeholder: '77 XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 8 },
  { iso: 'DM', name: 'Dominica', dialCode: '1', placeholder: '(767) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'DO', name: 'Dominican Republic', dialCode: '1', placeholder: '(809) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'EC', name: 'Ecuador', dialCode: '593', placeholder: '9X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'EG', name: 'Egypt', dialCode: '20', placeholder: '1X XXXX XXXX', maskGroups: [2, 4, 4], minDigits: 9, maxDigits: 10, stripLeadingZero: true },
  { iso: 'SV', name: 'El Salvador', dialCode: '503', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'GQ', name: 'Equatorial Guinea', dialCode: '240', placeholder: '222 XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9 },
  { iso: 'ER', name: 'Eritrea', dialCode: '291', placeholder: '7 XXX XXX', maskGroups: [1, 3, 3], minDigits: 7, maxDigits: 7, stripLeadingZero: true },
  { iso: 'EE', name: 'Estonia', dialCode: '372', placeholder: '5XXX XXXX', maskGroups: [4, 4], minDigits: 7, maxDigits: 8 },
  { iso: 'SZ', name: 'Eswatini', dialCode: '268', placeholder: '76XX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'FK', name: 'Falkland Islands', dialCode: '500', minDigits: 5, maxDigits: 5 },
  { iso: 'FO', name: 'Faroe Islands', dialCode: '298', minDigits: 6, maxDigits: 6 },
  { iso: 'FJ', name: 'Fiji', dialCode: '679', placeholder: 'XXX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 7 },
  { iso: 'FI', name: 'Finland', dialCode: '358', placeholder: '4X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 6, maxDigits: 12, stripLeadingZero: true },
  { iso: 'FR', name: 'France', dialCode: '33', placeholder: '6 XX XX XX XX', maskGroups: [1, 2, 2, 2, 2], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'GF', name: 'French Guiana', dialCode: '594', minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'PF', name: 'French Polynesia', dialCode: '689', minDigits: 8, maxDigits: 8 },
  { iso: 'GA', name: 'Gabon', dialCode: '241', minDigits: 7, maxDigits: 8 },
  { iso: 'GM', name: 'Gambia', dialCode: '220', placeholder: 'XXX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 7 },
  { iso: 'GE', name: 'Georgia', dialCode: '995', placeholder: '5XX XX XX XX', maskGroups: [3, 2, 2, 2], minDigits: 9, maxDigits: 9 },
  { iso: 'DE', name: 'Germany', dialCode: '49', placeholder: 'XXX XXXXXXX', maskGroups: [3, 7], minDigits: 10, maxDigits: 11, stripLeadingZero: true },
  { iso: 'GH', name: 'Ghana', dialCode: '233', placeholder: '2X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'GI', name: 'Gibraltar', dialCode: '350', minDigits: 8, maxDigits: 8 },
  { iso: 'GR', name: 'Greece', dialCode: '30', placeholder: '69X XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10 },
  { iso: 'GL', name: 'Greenland', dialCode: '299', minDigits: 6, maxDigits: 6 },
  { iso: 'GD', name: 'Grenada', dialCode: '1', placeholder: '(473) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'GP', name: 'Guadeloupe', dialCode: '590', minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'GU', name: 'Guam', dialCode: '1', placeholder: '(671) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'GT', name: 'Guatemala', dialCode: '502', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'GG', name: 'Guernsey', dialCode: '44', placeholder: 'XXXX XXXXXX', maskGroups: [4, 6], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'GN', name: 'Guinea', dialCode: '224', placeholder: '6XX XX XX XX', maskGroups: [3, 2, 2, 2], minDigits: 8, maxDigits: 9 },
  { iso: 'GW', name: 'Guinea-Bissau', dialCode: '245', placeholder: '9XX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 9 },
  { iso: 'GY', name: 'Guyana', dialCode: '592', placeholder: '6XX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 7 },
  { iso: 'HT', name: 'Haiti', dialCode: '509', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'HN', name: 'Honduras', dialCode: '504', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'HK', name: 'Hong Kong', dialCode: '852', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'HU', name: 'Hungary', dialCode: '36', placeholder: '20 XXX XXXX', maskGroups: [2, 3, 4], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'IS', name: 'Iceland', dialCode: '354', placeholder: 'XXX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 9 },
  { iso: 'IN', name: 'India', dialCode: '91', placeholder: 'XXXXX XXXXX', maskGroups: [5, 5], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'ID', name: 'Indonesia', dialCode: '62', placeholder: '8XX XXXX XXXX', maskGroups: [3, 4, 4], minDigits: 9, maxDigits: 12, stripLeadingZero: true },
  { iso: 'IR', name: 'Iran', dialCode: '98', placeholder: '9XX XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'IQ', name: 'Iraq', dialCode: '964', placeholder: '7XX XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'IE', name: 'Ireland', dialCode: '353', placeholder: '8X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'IM', name: 'Isle of Man', dialCode: '44', placeholder: 'XXXX XXXXXX', maskGroups: [4, 6], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'IL', name: 'Israel', dialCode: '972', placeholder: '5X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'IT', name: 'Italy', dialCode: '39', placeholder: '3XX XXX XXXX', maskGroups: [3, 3, 4], minDigits: 9, maxDigits: 11 },
  { iso: 'JM', name: 'Jamaica', dialCode: '1', placeholder: '(876) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'JP', name: 'Japan', dialCode: '81', placeholder: '90 XXXX XXXX', maskGroups: [2, 4, 4], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'JE', name: 'Jersey', dialCode: '44', placeholder: 'XXXX XXXXXX', maskGroups: [4, 6], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'JO', name: 'Jordan', dialCode: '962', placeholder: '7 XXXX XXXX', maskGroups: [1, 4, 4], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'KZ', name: 'Kazakhstan', dialCode: '7', placeholder: '7XX XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10 },
  { iso: 'KE', name: 'Kenya', dialCode: '254', placeholder: '7XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'KI', name: 'Kiribati', dialCode: '686', minDigits: 5, maxDigits: 8 },
  { iso: 'XK', name: 'Kosovo', dialCode: '383', placeholder: '4X XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso: 'KW', name: 'Kuwait', dialCode: '965', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'KG', name: 'Kyrgyzstan', dialCode: '996', placeholder: 'XXX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'LA', name: 'Laos', dialCode: '856', placeholder: '20 XX XXX XXX', maskGroups: [2, 2, 3, 3], minDigits: 8, maxDigits: 10, stripLeadingZero: true },
  { iso: 'LV', name: 'Latvia', dialCode: '371', placeholder: '2XXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'LB', name: 'Lebanon', dialCode: '961', placeholder: 'XX XXX XXX', maskGroups: [2, 3, 3], minDigits: 7, maxDigits: 8, stripLeadingZero: true },
  { iso: 'LS', name: 'Lesotho', dialCode: '266', placeholder: '5XXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'LR', name: 'Liberia', dialCode: '231', placeholder: '77 XXX XXXX', maskGroups: [2, 3, 4], minDigits: 7, maxDigits: 9, stripLeadingZero: true },
  { iso: 'LY', name: 'Libya', dialCode: '218', placeholder: '9X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'LI', name: 'Liechtenstein', dialCode: '423', placeholder: 'XXX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 9 },
  { iso: 'LT', name: 'Lithuania', dialCode: '370', placeholder: '6XX XXXXX', maskGroups: [3, 5], minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso: 'LU', name: 'Luxembourg', dialCode: '352', placeholder: '6XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 8, maxDigits: 11 },
  { iso: 'MO', name: 'Macao', dialCode: '853', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'MG', name: 'Madagascar', dialCode: '261', placeholder: '3X XX XXX XX', maskGroups: [2, 2, 3, 2], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'MW', name: 'Malawi', dialCode: '265', placeholder: '9XX XX XX XX', maskGroups: [3, 2, 2, 2], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'MY', name: 'Malaysia', dialCode: '60', placeholder: '1X XXXX XXXX', maskGroups: [2, 4, 4], minDigits: 9, maxDigits: 10, stripLeadingZero: true },
  { iso: 'MV', name: 'Maldives', dialCode: '960', placeholder: 'XXX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 7 },
  { iso: 'ML', name: 'Mali', dialCode: '223', placeholder: 'XX XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 8 },
  { iso: 'MT', name: 'Malta', dialCode: '356', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'MH', name: 'Marshall Islands', dialCode: '692', minDigits: 7, maxDigits: 7 },
  { iso: 'MQ', name: 'Martinique', dialCode: '596', minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'MR', name: 'Mauritania', dialCode: '222', placeholder: 'XX XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 8 },
  { iso: 'MU', name: 'Mauritius', dialCode: '230', placeholder: '5XXX XXXX', maskGroups: [4, 4], minDigits: 7, maxDigits: 8 },
  { iso: 'YT', name: 'Mayotte', dialCode: '262', minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'MX', name: 'Mexico', dialCode: '52', placeholder: 'XX XXXX XXXX', maskGroups: [2, 4, 4], minDigits: 10, maxDigits: 10 },
  { iso: 'FM', name: 'Micronesia', dialCode: '691', minDigits: 7, maxDigits: 7 },
  { iso: 'MD', name: 'Moldova', dialCode: '373', placeholder: 'XX XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso: 'MC', name: 'Monaco', dialCode: '377', placeholder: 'XX XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 9 },
  { iso: 'MN', name: 'Mongolia', dialCode: '976', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'ME', name: 'Montenegro', dialCode: '382', placeholder: '6X XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'MS', name: 'Montserrat', dialCode: '1', placeholder: '(664) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'MA', name: 'Morocco', dialCode: '212', placeholder: '6XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'MZ', name: 'Mozambique', dialCode: '258', placeholder: '8X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9 },
  { iso: 'MM', name: 'Myanmar', dialCode: '95', placeholder: '9 XXX XXX XX', maskGroups: [1, 3, 3, 2], minDigits: 8, maxDigits: 10, stripLeadingZero: true },
  { iso: 'NA', name: 'Namibia', dialCode: '264', placeholder: '81 XXX XXXX', maskGroups: [2, 3, 4], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'NR', name: 'Nauru', dialCode: '674', minDigits: 7, maxDigits: 7 },
  { iso: 'NP', name: 'Nepal', dialCode: '977', placeholder: '98X XXX XXXX', maskGroups: [3, 3, 4], minDigits: 8, maxDigits: 10, stripLeadingZero: true },
  { iso: 'NL', name: 'Netherlands', dialCode: '31', placeholder: '6 XXXX XXXX', maskGroups: [1, 4, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'NC', name: 'New Caledonia', dialCode: '687', minDigits: 6, maxDigits: 6 },
  { iso: 'NZ', name: 'New Zealand', dialCode: '64', placeholder: '2X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 8, maxDigits: 10, stripLeadingZero: true },
  { iso: 'NI', name: 'Nicaragua', dialCode: '505', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'NE', name: 'Niger', dialCode: '227', placeholder: '9X XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 8 },
  { iso: 'NG', name: 'Nigeria', dialCode: '234', placeholder: '80X XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'NU', name: 'Niue', dialCode: '683', minDigits: 4, maxDigits: 4 },
  { iso: 'NF', name: 'Norfolk Island', dialCode: '672', minDigits: 5, maxDigits: 6 },
  { iso: 'KP', name: 'North Korea', dialCode: '850', minDigits: 8, maxDigits: 10 },
  { iso: 'MK', name: 'North Macedonia', dialCode: '389', placeholder: '7X XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso: 'MP', name: 'Northern Mariana Islands', dialCode: '1', placeholder: '(670) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'NO', name: 'Norway', dialCode: '47', placeholder: 'XXX XX XXX', maskGroups: [3, 2, 3], minDigits: 8, maxDigits: 8 },
  { iso: 'OM', name: 'Oman', dialCode: '968', placeholder: '9XXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'PK', name: 'Pakistan', dialCode: '92', placeholder: '3XX XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'PW', name: 'Palau', dialCode: '680', minDigits: 7, maxDigits: 7 },
  { iso: 'PS', name: 'Palestine', dialCode: '970', placeholder: '59 XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'PA', name: 'Panama', dialCode: '507', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 7, maxDigits: 8 },
  { iso: 'PG', name: 'Papua New Guinea', dialCode: '675', placeholder: '7XXX XXXX', maskGroups: [4, 4], minDigits: 7, maxDigits: 8 },
  { iso: 'PY', name: 'Paraguay', dialCode: '595', placeholder: '9XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'PE', name: 'Peru', dialCode: '51', placeholder: '9XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9 },
  { iso: 'PH', name: 'Philippines', dialCode: '63', placeholder: '9XX XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'PL', name: 'Poland', dialCode: '48', placeholder: 'XXX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9 },
  { iso: 'PT', name: 'Portugal', dialCode: '351', placeholder: '9XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9 },
  { iso: 'PR', name: 'Puerto Rico', dialCode: '1', placeholder: '(787) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'QA', name: 'Qatar', dialCode: '974', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'RE', name: 'Réunion', dialCode: '262', placeholder: '692 XX XX XX', maskGroups: [3, 2, 2, 2], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'RO', name: 'Romania', dialCode: '40', placeholder: '7XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'RU', name: 'Russia', dialCode: '7', placeholder: '9XX XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10 },
  { iso: 'RW', name: 'Rwanda', dialCode: '250', placeholder: '78X XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'BL', name: 'Saint Barthélemy', dialCode: '590', minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'SH', name: 'Saint Helena', dialCode: '290', minDigits: 4, maxDigits: 5 },
  { iso: 'KN', name: 'Saint Kitts and Nevis', dialCode: '1', placeholder: '(869) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'LC', name: 'Saint Lucia', dialCode: '1', placeholder: '(758) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'MF', name: 'Saint Martin', dialCode: '590', minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'PM', name: 'Saint Pierre and Miquelon', dialCode: '508', minDigits: 6, maxDigits: 6 },
  { iso: 'VC', name: 'Saint Vincent and the Grenadines', dialCode: '1', placeholder: '(784) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'WS', name: 'Samoa', dialCode: '685', minDigits: 5, maxDigits: 7 },
  { iso: 'SM', name: 'San Marino', dialCode: '378', minDigits: 6, maxDigits: 10 },
  { iso: 'ST', name: 'São Tomé and Príncipe', dialCode: '239', minDigits: 7, maxDigits: 7 },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '966', placeholder: '5X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'SN', name: 'Senegal', dialCode: '221', placeholder: '7X XXX XX XX', maskGroups: [2, 3, 2, 2], minDigits: 9, maxDigits: 9 },
  { iso: 'RS', name: 'Serbia', dialCode: '381', placeholder: '6X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'SC', name: 'Seychelles', dialCode: '248', minDigits: 7, maxDigits: 7 },
  { iso: 'SL', name: 'Sierra Leone', dialCode: '232', placeholder: 'XX XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso: 'SG', name: 'Singapore', dialCode: '65', placeholder: 'XXXX XXXX', maskGroups: [4, 4], minDigits: 8, maxDigits: 8 },
  { iso: 'SX', name: 'Sint Maarten', dialCode: '1', placeholder: '(721) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'SK', name: 'Slovakia', dialCode: '421', placeholder: '9XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'SI', name: 'Slovenia', dialCode: '386', placeholder: 'XX XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso: 'SB', name: 'Solomon Islands', dialCode: '677', minDigits: 5, maxDigits: 7 },
  { iso: 'SO', name: 'Somalia', dialCode: '252', placeholder: '6X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 7, maxDigits: 9, stripLeadingZero: true },
  { iso: 'ZA', name: 'South Africa', dialCode: '27', placeholder: 'XX XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'KR', name: 'South Korea', dialCode: '82', placeholder: '10 XXXX XXXX', maskGroups: [2, 4, 4], minDigits: 9, maxDigits: 10, stripLeadingZero: true },
  { iso: 'SS', name: 'South Sudan', dialCode: '211', placeholder: '9XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'ES', name: 'Spain', dialCode: '34', placeholder: 'XXX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9 },
  { iso: 'LK', name: 'Sri Lanka', dialCode: '94', placeholder: '7X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'SD', name: 'Sudan', dialCode: '249', placeholder: '9X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'SR', name: 'Suriname', dialCode: '597', placeholder: 'XXX XXXX', maskGroups: [3, 4], minDigits: 6, maxDigits: 7 },
  { iso: 'SJ', name: 'Svalbard and Jan Mayen', dialCode: '47', minDigits: 8, maxDigits: 8 },
  { iso: 'SE', name: 'Sweden', dialCode: '46', placeholder: '7X XXX XX XX', maskGroups: [2, 3, 2, 2], minDigits: 7, maxDigits: 10, stripLeadingZero: true },
  { iso: 'CH', name: 'Switzerland', dialCode: '41', placeholder: '7X XXX XX XX', maskGroups: [2, 3, 2, 2], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'SY', name: 'Syria', dialCode: '963', placeholder: '9XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'TW', name: 'Taiwan', dialCode: '886', placeholder: '9XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'TJ', name: 'Tajikistan', dialCode: '992', placeholder: 'XX XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9 },
  { iso: 'TZ', name: 'Tanzania', dialCode: '255', placeholder: '7XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'TH', name: 'Thailand', dialCode: '66', placeholder: '8X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'TL', name: 'Timor-Leste', dialCode: '670', placeholder: '7XX XXXX', maskGroups: [3, 4], minDigits: 7, maxDigits: 8 },
  { iso: 'TG', name: 'Togo', dialCode: '228', placeholder: '9X XX XX XX', maskGroups: [2, 2, 2, 2], minDigits: 8, maxDigits: 8 },
  { iso: 'TK', name: 'Tokelau', dialCode: '690', minDigits: 4, maxDigits: 7 },
  { iso: 'TO', name: 'Tonga', dialCode: '676', minDigits: 5, maxDigits: 7 },
  { iso: 'TT', name: 'Trinidad and Tobago', dialCode: '1', placeholder: '(868) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'TN', name: 'Tunisia', dialCode: '216', placeholder: 'XX XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 8 },
  { iso: 'TR', name: 'Turkey', dialCode: '90', placeholder: '5XX XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'TM', name: 'Turkmenistan', dialCode: '993', placeholder: '6X XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 8, stripLeadingZero: true },
  { iso: 'TC', name: 'Turks and Caicos Islands', dialCode: '1', placeholder: '(649) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'TV', name: 'Tuvalu', dialCode: '688', minDigits: 5, maxDigits: 6 },
  { iso: 'VI', name: 'U.S. Virgin Islands', dialCode: '1', placeholder: '(340) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'UG', name: 'Uganda', dialCode: '256', placeholder: '7XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'UA', name: 'Ukraine', dialCode: '380', placeholder: 'XX XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'AE', name: 'United Arab Emirates', dialCode: '971', placeholder: '5X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'GB', name: 'United Kingdom', dialCode: '44', placeholder: 'XXXX XXXXXX', maskGroups: [4, 6], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'US', name: 'United States', dialCode: '1', placeholder: '(XXX) XXX-XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, parenthesesFirst: true, hyphenLast: true },
  { iso: 'UY', name: 'Uruguay', dialCode: '598', placeholder: '9X XXX XXX', maskGroups: [2, 3, 3], minDigits: 8, maxDigits: 9, stripLeadingZero: true },
  { iso: 'UZ', name: 'Uzbekistan', dialCode: '998', placeholder: 'XX XXX XX XX', maskGroups: [2, 3, 2, 2], minDigits: 9, maxDigits: 9 },
  { iso: 'VU', name: 'Vanuatu', dialCode: '678', minDigits: 5, maxDigits: 7 },
  { iso: 'VA', name: 'Vatican City', dialCode: '39', minDigits: 6, maxDigits: 11 },
  { iso: 'VE', name: 'Venezuela', dialCode: '58', placeholder: '4XX XXX XXXX', maskGroups: [3, 3, 4], minDigits: 10, maxDigits: 10, stripLeadingZero: true },
  { iso: 'VN', name: 'Vietnam', dialCode: '84', placeholder: '9X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 10, stripLeadingZero: true },
  { iso: 'WF', name: 'Wallis and Futuna', dialCode: '681', minDigits: 6, maxDigits: 6 },
  { iso: 'EH', name: 'Western Sahara', dialCode: '212', minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'YE', name: 'Yemen', dialCode: '967', placeholder: '7XX XXX XXX', maskGroups: [3, 3, 3], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'ZM', name: 'Zambia', dialCode: '260', placeholder: '9X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
  { iso: 'ZW', name: 'Zimbabwe', dialCode: '263', placeholder: '7X XXX XXXX', maskGroups: [2, 3, 4], minDigits: 9, maxDigits: 9, stripLeadingZero: true },
];

function buildSortedCountryCatalog(): readonly CountryDialCodeTemplate[] {
  const mapped: CountryDialCodeTemplate[] = RAW_COUNTRY_ENTRIES.map((entry) => {
    const maxAllowed = Math.max(1, 15 - entry.dialCode.length);
    const minDigits = Math.min(entry.minDigits ?? 6, maxAllowed);
    const maxDigits = Math.min(entry.maxDigits ?? 12, maxAllowed);
    return {
      iso: entry.iso,
      name: entry.name,
      flag: isoCodeToFlagEmoji(entry.iso),
      dialCode: entry.dialCode,
      placeholder: entry.placeholder ?? DEFAULT_FALLBACK_PLACEHOLDER,
      maskGroups: entry.maskGroups ?? DEFAULT_FALLBACK_GROUPS,
      minDigits,
      maxDigits,
      ...(entry.parenthesesFirst ? { parenthesesFirst: true } : {}),
      ...(entry.hyphenLast ? { hyphenLast: true } : {}),
      ...(entry.stripLeadingZero ? { stripLeadingZero: true } : {}),
    };
  });

  const ethiopia = mapped.find((c) => c.iso === 'ET');
  const rest = mapped
    .filter((c) => c.iso !== 'ET')
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

  return ethiopia ? [ethiopia, ...rest] : rest;
}

/**
 * Full 230+ country/territory dial code catalog with Ethiopia (+251) pinned first
 * and all remaining entries sorted A–Z.
 */
export const COUNTRY_DIAL_CODES: readonly CountryDialCodeTemplate[] = buildSortedCountryCatalog();
