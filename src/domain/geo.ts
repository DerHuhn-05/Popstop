// Kontinente, Ländernamen und Währungen für die weltweite Sammlung.

export const COUNTRY_TOTAL = 195; // UN-Mitglieder + 2 Beobachterstaaten

export const CONTINENTS = {
  AF: 'Afrika',
  AS: 'Asien',
  EU: 'Europa',
  NA: 'Nordamerika',
  SA: 'Südamerika',
  OC: 'Ozeanien',
  AN: 'Antarktis',
} as const;
export type ContinentCode = keyof typeof CONTINENTS;

/** Anzahl souveräner Staaten je Kontinent (für „x von y“). */
export const CONTINENT_TOTAL: Record<ContinentCode, number> = { AF: 54, AS: 48, EU: 44, NA: 23, SA: 12, OC: 14, AN: 0 };

const BY_CONTINENT: Record<ContinentCode, string> = {
  AF: 'DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU YT MA MZ NA NE NG RE RW SH ST SN SC SL SO ZA SS SD TZ TG TN UG EH ZM ZW',
  AS: 'AF AM AZ BH BD BT BN KH CN CY GE HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE IO',
  EU: 'AL AD AT BY BE BA BG HR CZ DK EE FO FI FR DE GI GR GG VA HU IS IE IM IT JE XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SJ SE CH UA GB AX',
  NA: 'AI AG AW BS BB BZ BM BQ VG CA KY CR CU CW DM DO SV GL GD GP GT HT HN JM MQ MX MS NI PA PR BL KN LC MF PM VC SX TT TC US VI UM',
  SA: 'AR BO BR CL CO EC FK GF GY PY PE SR UY VE GS',
  OC: 'AS AU CK FJ PF GU KI MH FM NR NC NZ NU NF MP PW PG PN WS SB TK TO TV VU WF',
  AN: 'AQ BV HM TF',
};

const CONTINENT_OF: Record<string, ContinentCode> = {};
for (const [c, list] of Object.entries(BY_CONTINENT)) for (const cc of list.split(' ')) CONTINENT_OF[cc] = c as ContinentCode;

export function continentOf(countryCode: string): ContinentCode | undefined {
  return CONTINENT_OF[countryCode.toUpperCase()];
}

let names: Intl.DisplayNames | undefined;
export function countryName(countryCode: string, fallback = countryCode): string {
  try {
    names ??= new Intl.DisplayNames(['de'], { type: 'region' });
    return names.of(countryCode.toUpperCase()) ?? fallback;
  } catch {
    return fallback;
  }
}

const EURO = 'AT BE HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES AD MC SM VA ME XK';
const CURRENCY: Record<string, string> = {
  US: 'USD', GB: 'GBP', CH: 'CHF', LI: 'CHF', PL: 'PLN', CZ: 'CZK', HU: 'HUF', DK: 'DKK', SE: 'SEK', NO: 'NOK',
  IS: 'ISK', RO: 'RON', BG: 'BGN', RS: 'RSD', TR: 'TRY', UA: 'UAH', JP: 'JPY', CN: 'CNY', KR: 'KRW', IN: 'INR',
  TH: 'THB', VN: 'VND', ID: 'IDR', SG: 'SGD', MY: 'MYR', PH: 'PHP', AU: 'AUD', NZ: 'NZD', CA: 'CAD', MX: 'MXN',
  BR: 'BRL', AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', ZA: 'ZAR', EG: 'EGP', MA: 'MAD', AE: 'AED', IL: 'ILS',
};
for (const cc of EURO.split(' ')) CURRENCY[cc] = 'EUR';

/** Währung, mit der das Preisfeld aus dem Land vorbelegt wird. */
export function currencyOf(countryCode: string): string {
  return CURRENCY[countryCode.toUpperCase()] ?? 'EUR';
}
