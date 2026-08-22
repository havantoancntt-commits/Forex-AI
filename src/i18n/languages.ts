export type Language = 'vi' | 'en' | 'zh' | 'ja' | 'ko' | 'es';

export interface LanguageInfo {
  code: Language;
  name: string;
  nativeName: string;
  flag: string;
  region: string;
  financialCenter: string;
  forexSession: string;
  timeZone: string;
  currencyPair: string;
  description: string;
}

export const SUPPORTED_LANGUAGES: LanguageInfo[] = [
  {
    code: 'vi',
    name: 'Vietnamese',
    nativeName: 'Tiếng Việt',
    flag: '🇻🇳',
    region: 'Việt Nam (Hà Nội / TP.HCM)',
    financialCenter: 'Southeast Asia Quant Hub',
    forexSession: 'Asian Session (07:00 - 16:00)',
    timeZone: 'UTC+7',
    currencyPair: 'XAU/USD, EUR/USD',
    description: 'Ngôn ngữ mặc định • Viện Nghiên Cứu Định Lượng Prof. TOAN',
  },
  {
    code: 'en',
    name: 'English',
    nativeName: 'English (US / Global)',
    flag: '🇺🇸',
    region: 'United States / United Kingdom',
    financialCenter: 'New York & London Interbank',
    forexSession: 'London / NY Overlap (13:00 - 17:00 UTC)',
    timeZone: 'UTC-5 / UTC+0',
    currencyPair: 'EUR/USD, GBP/USD, USD/JPY',
    description: 'International Institutional Standard • Tier-1 Liquidity Protocol',
  },
  {
    code: 'zh',
    name: 'Chinese',
    nativeName: '简体中文',
    flag: '🇨🇳',
    region: '中国 / 亚太金融中心 (上海 / 香港)',
    financialCenter: 'Shanghai & Hong Kong FX Hub',
    forexSession: 'Asian Interbank (09:00 - 18:00 UTC+8)',
    timeZone: 'UTC+8',
    currencyPair: 'USD/CNH, XAU/USD, EUR/USD',
    description: '顶级量化交易终端 • 机构级风险管理与实时智能信号',
  },
  {
    code: 'ja',
    name: 'Japanese',
    nativeName: '日本語',
    flag: '🇯🇵',
    region: '日本 (東京 / 大阪)',
    financialCenter: 'Tokyo Financial Exchange (TFX / BOJ)',
    forexSession: 'Tokyo Forex Session (09:00 - 17:00 JST)',
    timeZone: 'UTC+9',
    currencyPair: 'USD/JPY, EUR/JPY, GBP/JPY',
    description: '機関グレードクオンツ・オートトレーディングターミナル',
  },
  {
    code: 'ko',
    name: 'Korean',
    nativeName: '한국어',
    flag: '🇰🇷',
    region: '대한민국 (서울 / 부산 금융중심지)',
    financialCenter: 'Seoul Interbank FX & KRX Derivatives',
    forexSession: 'Seoul Session (09:00 - 15:30 KST)',
    timeZone: 'UTC+9',
    currencyPair: 'USD/KRW, EUR/USD, XAU/USD',
    description: '기관용 퀀트 알고리즘 트레이딩 및 AI 시그널 터미널',
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    flag: '🇪🇸',
    region: 'España / América Latina',
    financialCenter: 'Madrid & Latin American Trading Hubs',
    forexSession: 'European Trading Session (08:00 - 17:00 CET)',
    timeZone: 'UTC+1 / UTC-3',
    currencyPair: 'EUR/USD, USD/MXN, GBP/USD',
    description: 'Terminal de Trading Cuantitativo Institucional con IA y SMC',
  },
];

export function getLanguageInfo(code: Language): LanguageInfo {
  return (
    SUPPORTED_LANGUAGES.find(lang => lang.code === code) ||
    SUPPORTED_LANGUAGES[0]
  );
}
