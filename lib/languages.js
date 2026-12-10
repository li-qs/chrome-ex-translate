/**
 * 火山引擎机器翻译支持的语言。
 *
 * 官方语言列表：
 * https://docs.volcengine.com/docs/machine-translation/language-support?lang=zh
 *
 * `oneWayToChinese` 表示官方标注的「仅译入中文」语言：可以作为源语言，
 * 但不能作为目标语言。`sk` 官方标注「仅译入」，因此不能作为源语言。
 */

export const AUTO_LANGUAGE = Object.freeze({
  code: 'auto',
  zh: '自动检测',
  en: 'Detect language',
  auto: true,
});

const RAW_LANGUAGES = [
  ['zh', '中文（简体）', 'Chinese (Simplified)'],
  ['zh-Hant', '中文（繁体）', 'Chinese (Traditional)'],
  ['zh-Hant-hk', '中文（香港繁体）', 'Chinese (Hong Kong Traditional)'],
  ['zh-Hant-tw', '中文（台湾繁体）', 'Chinese (Taiwan Traditional)'],
  ['tn', '札那语', 'Tswana'],
  ['vi', '越南语', 'Vietnamese'],
  ['iu', '伊努克提图特语', 'Inuktitut'],
  ['it', '意大利语', 'Italian'],
  ['id', '印尼语', 'Indonesian'],
  ['hi', '印地语', 'Hindi'],
  ['en', '英语', 'English'],
  ['ho', '希里莫图语', 'Hiri Motu'],
  ['he', '希伯来语', 'Hebrew'],
  ['es', '西班牙语', 'Spanish'],
  ['el', '现代希腊语', 'Greek'],
  ['uk', '乌克兰语', 'Ukrainian'],
  ['ur', '乌尔都语', 'Urdu'],
  ['tk', '土库曼语', 'Turkmen'],
  ['tr', '土耳其语', 'Turkish'],
  ['ti', '提格里尼亚语', 'Tigrinya'],
  ['ty', '塔希提语', 'Tahitian'],
  ['tl', '他加禄语', 'Tagalog'],
  ['to', '汤加语', 'Tongan'],
  ['th', '泰语', 'Thai'],
  ['ta', '泰米尔语', 'Tamil'],
  ['te', '泰卢固语', 'Telugu'],
  ['sl', '斯洛文尼亚语', 'Slovenian'],
  ['sk', '斯洛伐克语', 'Slovak'],
  ['ss', '史瓦帝语', 'Swati'],
  ['eo', '世界语', 'Esperanto'],
  ['sm', '萨摩亚语', 'Samoan'],
  ['sg', '桑戈语', 'Sango'],
  ['st', '塞索托语', 'Southern Sotho'],
  ['sv', '瑞典语', 'Swedish'],
  ['ja', '日语', 'Japanese'],
  ['tw', '契维语', 'Twi'],
  ['qu', '奇楚瓦语', 'Quechua'],
  ['pt', '葡萄牙语', 'Portuguese'],
  ['pa', '旁遮普语', 'Punjabi'],
  ['no', '挪威语', 'Norwegian'],
  ['nb', '挪威布克莫尔语', 'Norwegian Bokmål'],
  ['nr', '南恩德贝勒语', 'South Ndebele'],
  ['my', '缅甸语', 'Burmese'],
  ['bn', '孟加拉语', 'Bengali'],
  ['mn', '蒙古语', 'Mongolian'],
  ['mh', '马绍尔语', 'Marshallese'],
  ['mk', '马其顿语', 'Macedonian'],
  ['ml', '马拉亚拉姆语', 'Malayalam'],
  ['mr', '马拉提语', 'Marathi'],
  ['ms', '马来语', 'Malay'],
  ['lu', '卢巴卡丹加语', 'Luba-Katanga'],
  ['ro', '罗马尼亚语', 'Romanian'],
  ['lt', '立陶宛语', 'Lithuanian'],
  ['lv', '拉脱维亚语', 'Latvian'],
  ['lo', '老挝语', 'Lao'],
  ['kj', '宽亚玛语', 'Kuanyama'],
  ['hr', '克罗地亚语', 'Croatian'],
  ['kn', '坎纳达语', 'Kannada'],
  ['ki', '基库尤语', 'Kikuyu'],
  ['cs', '捷克语', 'Czech'],
  ['ca', '加泰隆语', 'Catalan'],
  ['nl', '荷兰语', 'Dutch'],
  ['ko', '韩语', 'Korean'],
  ['ht', '海地克里奥尔语', 'Haitian Creole'],
  ['gu', '古吉拉特语', 'Gujarati'],
  ['ka', '格鲁吉亚语', 'Georgian'],
  ['kl', '格陵兰语', 'Greenlandic'],
  ['km', '高棉语', 'Khmer'],
  ['lg', '干达语', 'Ganda'],
  ['kg', '刚果语', 'Kongo'],
  ['fi', '芬兰语', 'Finnish'],
  ['fj', '斐济语', 'Fijian'],
  ['fr', '法语', 'French'],
  ['ru', '俄语', 'Russian'],
  ['ng', '恩敦加语', 'Ndonga'],
  ['de', '德语', 'German'],
  ['tt', '鞑靼语', 'Tatar'],
  ['da', '丹麦语', 'Danish'],
  ['ts', '聪加语', 'Tsonga'],
  ['cv', '楚瓦什语', 'Chuvash'],
  ['fa', '波斯语', 'Persian'],
  ['bs', '波斯尼亚语', 'Bosnian'],
  ['pl', '波兰语', 'Polish'],
  ['bi', '比斯拉玛语', 'Bislama'],
  ['nd', '北恩德贝勒语', 'North Ndebele'],
  ['ba', '巴什基尔语', 'Bashkir'],
  ['bg', '保加利亚语', 'Bulgarian'],
  ['az', '阿塞拜疆语', 'Azerbaijani'],
  ['ar', '阿拉伯语', 'Arabic'],
  ['af', '阿非利堪斯语', 'Afrikaans'],
  ['sq', '阿尔巴尼亚语', 'Albanian'],
  ['ab', '阿布哈兹语', 'Abkhazian'],
  ['os', '奥塞梯语', 'Ossetian'],
  ['ee', '埃维语', 'Ewe'],
  ['et', '爱沙尼亚语', 'Estonian'],
  ['ay', '艾马拉语', 'Aymara'],
  ['lzh', '中文（文言文）', 'Literary Chinese'],
  ['am', '阿姆哈拉语', 'Amharic'],
  ['ckb', '中库尔德语', 'Central Kurdish'],
  ['cy', '威尔士语', 'Welsh'],
  ['gl', '加利西亚语', 'Galician'],
  ['ha', '豪萨语', 'Hausa'],
  ['hy', '亚美尼亚语', 'Armenian'],
  ['ig', '伊博语', 'Igbo'],
  ['kmr', '北库尔德语', 'Northern Kurdish'],
  ['ln', '林加拉语', 'Lingala'],
  ['nso', '北索托语', 'Northern Sotho'],
  ['ny', '齐切瓦语', 'Chewa'],
  ['om', '奥洛莫语', 'Oromo'],
  ['sn', '绍纳语', 'Shona'],
  ['so', '索马里语', 'Somali'],
  ['sr', '塞尔维亚语', 'Serbian'],
  ['sw', '斯瓦希里语', 'Swahili'],
  ['xh', '科萨语', 'Xhosa'],
  ['yo', '约鲁巴语', 'Yoruba'],
  ['zu', '祖鲁语', 'Zulu'],
  ['bo', '藏语', 'Tibetan', true],
  ['nan', '闽南语', 'Hokkien', true],
  ['wuu', '吴语', 'Wu Chinese', true],
  ['yue', '粤语', 'Cantonese', true],
  ['cmn', '西南官话', 'Southwestern Mandarin', true],
  ['ug', '维吾尔语', 'Uyghur', true],
  ['fuv', '尼日利亚富拉语', 'Nigerian Fulfulde'],
  ['hu', '匈牙利语', 'Hungarian'],
  ['kam', '坎巴语', 'Kamba'],
  ['luo', '肯尼亚语', 'Dholuo'],
  ['rw', '基尼阿万达语', 'Kinyarwanda'],
  ['umb', '卢欧语', 'Umbundu'],
  ['wo', '沃洛夫语', 'Wolof'],
];

export const LANGUAGES = RAW_LANGUAGES.map(([code, zh, en, oneWayToChinese = false]) =>
  Object.freeze({ code, zh, en, oneWayToChinese }),
);

const collator = new Intl.Collator('zh-Hans-CN');

/** 下拉菜单中优先展示的常用语言。 */
export const COMMON_CODES = [
  'zh',
  'zh-Hant',
  'en',
  'ja',
  'ko',
  'fr',
  'de',
  'es',
  'ru',
  'pt',
  'it',
  'ar',
  'th',
  'vi',
  'id',
  'hi',
  'nl',
  'tr',
  'pl',
  'uk',
];

const languageByCode = new Map();
const languageByLowerCode = new Map();

for (const language of LANGUAGES) {
  languageByCode.set(language.code, language);
  languageByLowerCode.set(language.code.toLowerCase(), language);
}

const commonRank = new Map(COMMON_CODES.map((code, index) => [code, index]));

/** 可作为源语言的语言（`sk` 仅支持译入，不能作为源语言）。 */
export const SOURCE_LANGUAGES = LANGUAGES.filter((language) => language.code !== 'sk').sort(
  (a, b) => {
    const aRank = commonRank.get(a.code);
    const bRank = commonRank.get(b.code);
    if (aRank !== undefined || bRank !== undefined) {
      if (aRank === undefined) return 1;
      if (bRank === undefined) return -1;
      return aRank - bRank;
    }
    return collator.compare(a.zh, b.zh);
  },
);

/** 可作为目标语言的语言（「仅译入中文」的语言不能作为目标语言）。 */
export const TARGET_LANGUAGES = LANGUAGES.filter((language) => !language.oneWayToChinese).sort(
  (a, b) => {
    const aRank = commonRank.get(a.code);
    const bRank = commonRank.get(b.code);
    if (aRank !== undefined || bRank !== undefined) {
      if (aRank === undefined) return 1;
      if (bRank === undefined) return -1;
      return aRank - bRank;
    }
    return collator.compare(a.zh, b.zh);
  },
);

export const SIGN_UP_LANGUAGE_COUNT = LANGUAGES.length;

export function getLanguage(code) {
  if (!code || code === 'auto') return AUTO_LANGUAGE;
  return languageByCode.get(code) || languageByLowerCode.get(String(code).toLowerCase()) || null;
}

/** 把接口返回的检测语言（大小写可能不规范）规范成官方 code。 */
export function normalizeLangCode(code) {
  if (!code) return '';
  const raw = String(code).trim().replace(/_/g, '-');
  if (!raw) return '';
  if (raw.toLowerCase() === 'auto') return 'auto';
  return getLanguage(raw)?.code || raw;
}

export function languageName(code, locale = 'zh') {
  if (!code || code === 'auto') return locale === 'en' ? AUTO_LANGUAGE.en : AUTO_LANGUAGE.zh;
  const language = getLanguage(code);
  if (!language) return code;
  return locale === 'en' ? language.en : language.zh;
}

export function isLanguageSupported(code, kind = 'target') {
  const language = getLanguage(code);
  if (!language || language.auto) return false;
  if (kind === 'source') return language.code !== 'sk';
  if (kind === 'target') return !language.oneWayToChinese;
  return true;
}

/**
 * 朗读用的 BCP 47 语言标签。系统语音往往只按主要语言匹配，
 * 因此这里尽量给出最常见的地区变体。
 */
const SPEECH_TAGS = {
  zh: 'zh-CN',
  'zh-Hant': 'zh-TW',
  'zh-Hant-hk': 'zh-HK',
  'zh-Hant-tw': 'zh-TW',
  lzh: 'zh-CN',
  yue: 'zh-HK',
  nan: 'zh-CN',
  wuu: 'zh-CN',
  cmn: 'zh-CN',
  bo: 'bo-CN',
  ug: 'ug-CN',
  en: 'en-US',
  ja: 'ja-JP',
  ko: 'ko-KR',
  fr: 'fr-FR',
  de: 'de-DE',
  es: 'es-ES',
  ru: 'ru-RU',
  pt: 'pt-PT',
  it: 'it-IT',
  ar: 'ar-SA',
  th: 'th-TH',
  vi: 'vi-VN',
  id: 'id-ID',
  hi: 'hi-IN',
  nl: 'nl-NL',
  tr: 'tr-TR',
  pl: 'pl-PL',
  uk: 'uk-UA',
  cs: 'cs-CZ',
  da: 'da-DK',
  fi: 'fi-FI',
  el: 'el-GR',
  he: 'he-IL',
  hu: 'hu-HU',
  no: 'nb-NO',
  nb: 'nb-NO',
  ro: 'ro-RO',
  sk: 'sk-SK',
  sl: 'sl-SI',
  sv: 'sv-SE',
  bg: 'bg-BG',
  hr: 'hr-HR',
  lt: 'lt-LT',
  lv: 'lv-LV',
  et: 'et-EE',
  fa: 'fa-IR',
  ur: 'ur-PK',
  ta: 'ta-IN',
  te: 'te-IN',
  ml: 'ml-IN',
  kn: 'kn-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  bn: 'bn-IN',
  pa: 'pa-IN',
  sr: 'sr-RS',
  ms: 'ms-MY',
  tl: 'fil-PH',
  sw: 'sw-KE',
  af: 'af-ZA',
  sq: 'sq-AL',
  hy: 'hy-AM',
  ka: 'ka-GE',
  az: 'az-AZ',
  kk: 'kk-KZ',
  mn: 'mn-MN',
  ne: 'ne-NP',
  si: 'si-LK',
  km: 'km-KH',
  lo: 'lo-LA',
  my: 'my-MM',
  am: 'am-ET',
  so: 'so-SO',
  yo: 'yo-NG',
  zu: 'zu-ZA',
  xh: 'xh-ZA',
  ig: 'ig-NG',
  ha: 'ha-NG',
};

export function speechTagFor(code) {
  const normalized = normalizeLangCode(code);
  if (!normalized || normalized === 'auto') return '';
  if (SPEECH_TAGS[normalized]) return SPEECH_TAGS[normalized];
  const language = getLanguage(normalized);
  if (language?.code === 'zh-Hant') return 'zh-TW';
  return normalized;
}

/** 英文单词（用于查 IPA，只支持单个单词）。 */
export function isSingleEnglishWord(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed || trimmed.length > 60) return false;
  return /^[A-Za-z][A-Za-z'’-]*$/.test(trimmed);
}
