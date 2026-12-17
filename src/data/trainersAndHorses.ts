import {
  ActiveRaceConfig,
  CalendarFixture,
  CareerState,
  CoatColor,
  GameDifficulty,
  GoingType,
  HorseData,
  JockeyStats,
  RaceClass,
  RaceRunner,
  RacecourseId,
  RideOffer,
  RunningStyle,
  SilkPattern,
  TacticInstruction,
  TrainerRelation,
  WeatherType,
  getApprenticeClaim,
} from '../types/game';
import { RACECOURSES } from './racecourses';
import { rollWeatherAndGoing } from './calendar';

export const INITIAL_TRAINERS: TrainerRelation[] = [
  {
    id: 'hk_leung',
    name: '梁志堅馬房',
    englishName: 'K. Leung Stable',
    title: '見習騎師導師 · 華人老牌馬房',
    region: 'HK',
    specialty: '善於發掘中下班草泥實力馬，提攜見習小將不遺餘力',
    preferredCourse: 'shatin_awt',
    preferredTactic: 'stalk',
    trust: 38,
    minClass: 'C5',
    maxClass: 'C2',
    silkPrimary: '#1D5B47',
    silkSecondary: '#D4AF37',
    silkPattern: 'sash',
    winsTogether: 0,
    ridesTogether: 0,
    bio: '你的啟蒙師傅馬房，最初幾季為你提供穩定的晨操機會與五、四班實戰坐騎。',
  },
  {
    id: 'hk_fong',
    name: '方耀榮馬房',
    englishName: 'C. Fong Racing',
    title: '快活谷夜賽之王',
    region: 'HK',
    specialty: '跑馬地急彎專家，重視貼欄走位與減磅優勢',
    preferredCourse: 'happy_valley',
    preferredTactic: 'lead',
    trust: 20,
    minClass: 'C5',
    maxClass: 'C1',
    silkPrimary: '#8E1E2D',
    silkSecondary: '#F4E2B8',
    silkPattern: 'diamonds',
    winsTogether: 0,
    ridesTogether: 0,
    bio: '港島夜賽常勝軍，極度青睞敢於在跑馬地搶佔內欄並善用減磅的年輕騎師。',
  },
  {
    id: 'hk_choi',
    name: '蔡永明馬房',
    englishName: 'J. Choi Stables',
    title: '沙田冠軍大馬房',
    region: 'HK',
    specialty: '長途與四歲打吡班霸，擅長留前鬥後末段爆發',
    preferredCourse: 'shatin_turf',
    preferredTactic: 'close_late',
    trust: 10,
    minClass: 'C3',
    maxClass: 'G1',
    silkPrimary: '#173A6E',
    silkSecondary: '#E5B94C',
    silkPattern: 'stripes',
    winsTogether: 0,
    ridesTogether: 0,
    bio: '香港馬壇班霸，坐擁多匹香港打吡與國際一級賽冠軍，只將帥印交給步速精準的頂尖騎師。',
  },
  {
    id: 'hk_so',
    name: '蘇啟明馬房',
    englishName: 'D. So Racing',
    title: '短途閃電專家',
    region: 'HK',
    specialty: '沙田直路 1000–1400 米短途爆發力見稱',
    preferredCourse: 'shatin_turf',
    preferredTactic: 'stalk',
    trust: 16,
    minClass: 'C4',
    maxClass: 'G1',
    silkPrimary: '#28527A',
    silkSecondary: '#F6F3EB',
    silkPattern: 'chevron',
    winsTogether: 0,
    ridesTogether: 0,
    bio: '旗下短途佳駟雲集，極看重騎師出閘瞬間的敏捷反應與最後三百米推騎節奏。',
  },
  {
    id: 'hk_law',
    name: '羅德華馬房',
    englishName: 'F. Law Heritage',
    title: '中長途大賽名門',
    region: 'HK',
    specialty: '1600–2400 米級際賽與國際賽常客',
    preferredCourse: 'shatin_turf',
    preferredTactic: 'cover_mid',
    trust: 12,
    minClass: 'C3',
    maxClass: 'G1',
    silkPrimary: '#522546',
    silkSecondary: '#D8B45A',
    silkPattern: 'star',
    winsTogether: 0,
    ridesTogether: 0,
    bio: '以調教長途及泥草雙棲名駒聞名，要求騎師在中段找到完美遮擋保存氣量。',
  },
  {
    id: 'jp_kunieda',
    name: '國枝榮遠征馬房',
    englishName: 'Sakura Elite JP',
    title: '日本一級賽遠征邀請方',
    region: 'JP',
    specialty: '東京競馬場左轉 2400 米高速草地戰',
    preferredCourse: 'tokyo',
    preferredTactic: 'cover_mid',
    trust: 15,
    minClass: 'G1',
    maxClass: 'G1',
    silkPrimary: '#C02942',
    silkSecondary: '#FFFFFF',
    silkPattern: 'hoops',
    winsTogether: 0,
    ridesTogether: 0,
    bio: '日本中央競馬會頂級名門，誠邀在香港國際賽揚名立萬的騎師客串出戰日本盃。',
  },
  {
    id: 'fr_fabre',
    name: '費伯華巴黎馬房',
    englishName: 'Chantilly Royale FR',
    title: '法國凱旋門傳奇馬房',
    region: 'FR',
    specialty: '巴黎隆尚起伏軟地長途大賽',
    preferredCourse: 'longchamp',
    preferredTactic: 'close_late',
    trust: 15,
    minClass: 'G1',
    maxClass: 'G1',
    silkPrimary: '#1E3C72',
    silkSecondary: '#E3C370',
    silkPattern: 'sash',
    winsTogether: 0,
    ridesTogether: 0,
    bio: '歐洲殿堂級練馬師，唯有聲望蜚聲國際的騎師方能獲得策騎法國雄駒問鼎凱旋門的邀請。',
  },
  {
    id: 'uk_obrien',
    name: '岳伯仁皇家馬房',
    englishName: 'Ascot Crown UK',
    title: '英國皇家雅士谷名門',
    region: 'UK',
    specialty: '雅士谷經典長途與英皇錦標',
    preferredCourse: 'ascot',
    preferredTactic: 'stalk',
    trust: 15,
    minClass: 'G1',
    maxClass: 'G1',
    silkPrimary: '#1A4331',
    silkSecondary: '#F2C94C',
    silkPattern: 'diamonds',
    winsTogether: 0,
    ridesTogether: 0,
    bio: '英國皇室賽期班霸，每年六月邀請世界級騎師代表出征皇家雅士谷一級賽。',
  },
];

const HK_NAME_PREFIX = [
  '金鑽', '浪漫', '嘉應', '美麗', '加州', '錶之', '遨遊', '永遠', '將王', '川河',
  '銀亮', '飛輪', '紅運', '星運', '好運', '勝得', '電訊', '超霸', '烈火', '順勢',
  '開心', '龍鼓', '寶賢', '維港', '駿馬', '威武', '天行', '紫荊', '皇龍', '勁速',
  '鴻運', '閃電', '凱旋', '赤兔', '御風', '碧海', '雄獅', '翡翠', '金榜', '旭日',
];

const HK_NAME_SUFFIX = [
  '勇士', '貴人', '高昇', '同享', '星球', '銀河', '氣泡', '美麗', '尊駒', '飛馳',
  '精神', '奇兵', '威龍', '駒王', '之星', '神駿', '明珠', '風暴', '快車', '傳奇',
  '福星', '寶駒', '霸王', '先鋒', '烈焰', '飛鷹', '追風', '戰神', '精英', '王者',
];

const OVERSEAS_NAMES: Record<'JP' | 'FR' | 'UK', string[]> = {
  JP: ['春秋分影', '櫻花帝皇', '富士神駒', '東瀛蒼龍', '星夜疾風', '大和榮光'],
  FR: ['凱旋金獅', '香榭麗舍', '塞納星辰', '波爾多王', '凡爾賽爵', '高盧雄鷹'],
  UK: ['白金皇冠', '泰晤士龍', '溫莎騎士', '不列顛星', '蘇格蘭劍', '皇家凱歌'],
};

const OWNER_NAMES = [
  '香港賽馬團體', '獅子山團體', '維港名仕會', '太平山馬主會', '金鐘精英團體',
  '淺水灣賽馬會', '紫荊榮耀團體', '香江同心團體', '半島名駒團體', '赤柱駿馬會',
];

const RIVAL_JOCKEYS = [
  '潘頓', '布文', '田泰安', '何澤堯', '艾道拿', '班德禮', '梁家俊', '蔡明紹',
  '巴度', '霍宏聲', '董明朗', '鍾易禮', '周俊樂', '賀銘年', '麥道朗', '莫雷拉',
  '李慕華', '川田將雅', '蘇銘倫', '莫雅', '布宜學',
];

const SILK_PALETTES: [string, string][] = [
  ['#164A37', '#DFBE72'],
  ['#8F1D2C', '#F7E7C6'],
  ['#1A3E73', '#E8C054'],
  ['#4E2A5C', '#F2E5C6'],
  ['#A64B2A', '#FDF3DF'],
  ['#1E5F74', '#E6B84F'],
  ['#2B2D42', '#D90429'],
  ['#1B4332', '#95D5B2'],
  ['#7F4F24', '#F4D35E'],
  ['#3D5A80', '#EE6C4D'],
  ['#5C162E', '#E2C078'],
  ['#0B3954', '#BFD7EA'],
];

const COATS: CoatColor[] = ['bay', 'dark_bay', 'chestnut', 'grey', 'black', 'roan'];
const PATTERNS: SilkPattern[] = ['stripes', 'sash', 'diamonds', 'hoops', 'chevron', 'star'];
const STYLES: RunningStyle[] = ['front', 'stalker', 'midfield', 'closer'];

export const CLASS_RATING_RANGE: Record<RaceClass, [number, number]> = {
  C5: [25, 42],
  C4: [42, 62],
  C3: [62, 82],
  C2: [82, 100],
  C1: [96, 114],
  G3: [102, 118],
  G2: [110, 124],
  G1: [118, 134],
};

export const CLASS_PURSE_HKD: Record<RaceClass, number> = {
  C5: 875000,
  C4: 1170000,
  C3: 1860000,
  C2: 2840000,
  C1: 3720000,
  G3: 4200000,
  G2: 5350000,
  G1: 28000000,
};

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateHorseName(usedNames: Set<string>, region: 'HK' | 'JP' | 'FR' | 'UK' = 'HK'): string {
  if (region !== 'HK') {
    for (const candidate of OVERSEAS_NAMES[region]) {
      if (!usedNames.has(candidate)) {
        usedNames.add(candidate);
        return candidate;
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const name = pick(HK_NAME_PREFIX) + pick(HK_NAME_SUFFIX);
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
  }
  const fallback = `香江駿駒${randInt(10, 99)}`;
  usedNames.add(fallback);
  return fallback;
}

export function generateHorseForClass(
  raceClass: RaceClass,
  distance: number,
  trainer: TrainerRelation,
  usedNames: Set<string>,
  qualityBias = 0, // -10 to +10
  forcedStyle?: RunningStyle
): HorseData {
  const [minR, maxR] = CLASS_RATING_RANGE[raceClass];
  const rating = clamp(randInt(minR, maxR) + Math.round(qualityBias), minR - 4, 136);
  // Normalize rating (25..135) to base stat scale (44..95)
  const baseStat = 42 + ((rating - 25) / 110) * 53;

  const style = forcedStyle ?? pick(STYLES);
  const styleSpeedMod = style === 'front' ? 2 : style === 'stalker' ? 1 : style === 'closer' ? -1 : 0;
  const styleKickMod = style === 'closer' ? 7 : style === 'midfield' ? 4 : style === 'front' ? -2 : 1;
  const styleStamMod = (distance >= 1800 ? 4 : 0) + (style === 'closer' ? 2 : 0);

  const palette = Math.random() < 0.45 ? [trainer.silkPrimary, trainer.silkSecondary] : pick(SILK_PALETTES);

  return {
    id: `horse_${Math.random().toString(36).slice(2, 9)}`,
    name: generateHorseName(usedNames, trainer.region),
    age: raceClass === 'G1' ? randInt(4, 6) : randInt(3, 7),
    rating,
    raceClass,
    coat: pick(COATS),
    speed: clamp(Math.round(baseStat + styleSpeedMod + randInt(-6, 6)), 38, 99),
    kick: clamp(Math.round(baseStat + styleKickMod + randInt(-7, 7)), 38, 99),
    stamina: clamp(Math.round(baseStat + styleStamMod + randInt(-6, 6)), 38, 99),
    goingAptitude: clamp(Math.round(baseStat + randInt(-12, 12)), 36, 98),
    runningStyle: style,
    preferredDistance: distance,
    trainerId: trainer.id,
    ownerName: pick(OWNER_NAMES),
    silkPrimary: palette[0],
    silkSecondary: palette[1],
    silkPattern: Math.random() < 0.4 ? trainer.silkPattern : pick(PATTERNS),
    recentForm: [
      randInt(1, 10),
      randInt(1, 10),
      randInt(1, 10),
      randInt(1, 10),
    ].map((pos) => (qualityBias > 2 ? Math.max(1, pos - 2) : pos)),
  };
}

export interface ClassPromotionRule {
  cls: RaceClass;
  minReputation: number;
  minWins: number;
  minTrust: number;
}

export const CLASS_PROMOTION_RULES: ClassPromotionRule[] = [
  { cls: 'C5', minReputation: 0, minWins: 0, minTrust: 0 },
  { cls: 'C4', minReputation: 95, minWins: 5, minTrust: 48 },
  { cls: 'C3', minReputation: 210, minWins: 14, minTrust: 58 },
  { cls: 'C2', minReputation: 360, minWins: 28, minTrust: 68 },
  { cls: 'C1', minReputation: 520, minWins: 45, minTrust: 76 },
  { cls: 'G3', minReputation: 650, minWins: 60, minTrust: 82 },
  { cls: 'G2', minReputation: 780, minWins: 78, minTrust: 88 },
  { cls: 'G1', minReputation: 880, minWins: 95, minTrust: 92 },
];

const CLASS_PROMOTION_RULES_EASY: ClassPromotionRule[] = [
  { cls: 'C5', minReputation: 0, minWins: 0, minTrust: 0 },
  { cls: 'C4', minReputation: 65, minWins: 3, minTrust: 42 },
  { cls: 'C3', minReputation: 155, minWins: 10, minTrust: 50 },
  { cls: 'C2', minReputation: 270, minWins: 20, minTrust: 60 },
  { cls: 'C1', minReputation: 400, minWins: 34, minTrust: 68 },
  { cls: 'G3', minReputation: 510, minWins: 46, minTrust: 75 },
  { cls: 'G2', minReputation: 620, minWins: 60, minTrust: 82 },
  { cls: 'G1', minReputation: 720, minWins: 74, minTrust: 86 },
];

const CLASS_PROMOTION_RULES_HARD: ClassPromotionRule[] = [
  { cls: 'C5', minReputation: 0, minWins: 0, minTrust: 0 },
  { cls: 'C4', minReputation: 120, minWins: 7, minTrust: 54 },
  { cls: 'C3', minReputation: 260, minWins: 18, minTrust: 64 },
  { cls: 'C2', minReputation: 430, minWins: 34, minTrust: 74 },
  { cls: 'C1', minReputation: 600, minWins: 54, minTrust: 82 },
  { cls: 'G3', minReputation: 730, minWins: 70, minTrust: 87 },
  { cls: 'G2', minReputation: 840, minWins: 88, minTrust: 91 },
  { cls: 'G1', minReputation: 940, minWins: 108, minTrust: 95 },
];

export function getClassPromotionRules(difficulty: GameDifficulty = 'normal'): ClassPromotionRule[] {
  if (difficulty === 'easy') return CLASS_PROMOTION_RULES_EASY;
  if (difficulty === 'hard') return CLASS_PROMOTION_RULES_HARD;
  return CLASS_PROMOTION_RULES;
}

export function getUnlockedClasses(
  reputation: number,
  totalWins: number,
  trainerTrust: number = 0,
  difficulty: GameDifficulty = 'normal'
): RaceClass[] {
  return getClassPromotionRules(difficulty)
    .filter(
      (rule) =>
        reputation >= rule.minReputation &&
        totalWins >= rule.minWins &&
        trainerTrust >= rule.minTrust
    )
    .map((rule) => rule.cls);
}

const DISTANCES_BY_COURSE: Record<RacecourseId, number[]> = {
  shatin_turf: [1200, 1400, 1600, 1800, 2000, 2400],
  shatin_awt: [1200, 1650, 1800],
  happy_valley: [1000, 1200, 1650, 1800],
  tokyo: [2400],
  longchamp: [2400],
  ascot: [2400],
};

function tacticForStyle(style: RunningStyle): TacticInstruction {
  switch (style) {
    case 'front':
      return 'lead';
    case 'stalker':
      return 'stalk';
    case 'midfield':
      return 'cover_mid';
    case 'closer':
      return 'close_late';
  }
}

/**
 * 依據騎師目前知名度、練馬師信任度與本週賽程產生策騎聘約。
 * 見習初期（第 1 季前段）可能某些星期完全沒有坐騎，且坐騎實力偏弱，真實還原見習騎師起步困境！
 */
export function generateWeeklyOffers(
  career: CareerState,
  fixture: CalendarFixture
): RideOffer[] {
  const offers: RideOffer[] = [];
  const usedNames = new Set<string>();
  const hkTrainers = career.trainers.filter((t) => t.region === 'HK');
  const maxTrust = Math.max(...hkTrainers.map((t) => t.trust));

  const difficulty: GameDifficulty = career.difficulty || 'normal';
  const rideChanceDelta = difficulty === 'easy' ? 0.16 : difficulty === 'hard' ? -0.07 : 0;
  const mountQualityShift = difficulty === 'easy' ? 3 : difficulty === 'hard' ? -2 : 0;
  const invReqMult = difficulty === 'easy' ? 0.8 : difficulty === 'hard' ? 1.1 : 1.0;

  // Base probability of getting at least 1 ride this week:
  // Week 1 Season 1 always gives 1 introductory Class 5 ride from mentor so player experiences 3D racing early!
  const isVeryFirstWeek = career.season === 1 && career.week === 1;
  const hasTrackworkBonus = career.trackworkBonusTrainerId !== null;
  const baseRideChance = clamp(
    0.34 + career.reputation * 0.0014 + maxTrust * 0.006 + (hasTrackworkBonus ? 0.35 : 0) + rideChanceDelta,
    0.22,
    0.98
  );

  // Determine how many HK ride offers appear this week (0 to 3)
  let hkOfferCount = 0;
  if (isVeryFirstWeek) {
    hkOfferCount = 1;
  } else if (Math.random() < baseRideChance) {
    hkOfferCount = 1;
    if (career.reputation >= 140 || maxTrust >= 50 || hasTrackworkBonus) {
      if (Math.random() < 0.55) hkOfferCount = 2;
    }
    if (career.reputation >= 360 || maxTrust >= 74) {
      if (Math.random() < 0.55) hkOfferCount = 3;
    }
  }

  const courseWeatherCache = new Map<RacecourseId, { weather: WeatherType; going: GoingType; windSpeedMps: number }>();
  const getWeather = (cid: RacecourseId) => {
    if (!courseWeatherCache.has(cid)) {
      courseWeatherCache.set(cid, rollWeatherAndGoing(fixture.week, cid, RACECOURSES[cid].isNight));
    }
    return courseWeatherCache.get(cid)!;
  };

  // Sort HK trainers weighted by trust & trackwork bonus
  const weightedTrainers = [...hkTrainers].sort((a, b) => {
    const scoreA = a.trust + (a.id === career.trackworkBonusTrainerId ? 35 : 0) + Math.random() * 25;
    const scoreB = b.trust + (b.id === career.trackworkBonusTrainerId ? 35 : 0) + Math.random() * 25;
    return scoreB - scoreA;
  });

  // 1. Check if qualified for this week's Marquee HK Feature Race (e.g., Derby, HKIR, QEII Cup)
  if (fixture.featureRaceName && fixture.featureRaceClass) {
    const allClassOrder: RaceClass[] = ['C5', 'C4', 'C3', 'C2', 'C1', 'G3', 'G2', 'G1'];
    const featClassIdx = allClassOrder.indexOf(fixture.featureRaceClass);
    const eligibleFeatureTrainers = hkTrainers
      .filter((t) => allClassOrder.indexOf(t.maxClass) >= featClassIdx)
      .sort((a, b) => b.trust - a.trust);
    const topTrainer = eligibleFeatureTrainers[0] || weightedTrainers[0];
    const unlocked = getUnlockedClasses(career.reputation, career.totalWins, topTrainer.trust, difficulty);
    const qualifiedForFeature =
      unlocked.includes(fixture.featureRaceClass) ||
      (fixture.featureRaceName.includes('打吡') &&
        career.reputation >= Math.round(540 * invReqMult) &&
        career.totalWins >= Math.round(45 * invReqMult) &&
        topTrainer.trust >= (difficulty === 'easy' ? 68 : difficulty === 'hard' ? 82 : 76));

    if (qualifiedForFeature) {
      const cid = fixture.primaryCourse;
      const dist = fixture.featureDistance || 1600;
      const { weather, going } = getWeather(cid);
      const qualityBias = (topTrainer.trust >= 75 ? 4 : -1) + mountQualityShift;
      const horse = generateHorseForClass(fixture.featureRaceClass, dist, topTrainer, usedNames, qualityBias);
      const fieldSize = 12;
      const draw = randInt(1, fieldSize);
      const claim = getApprenticeClaim(career.totalWins);
      const baseWeight = randInt(118, 128);
      const odds = Number(clamp(14 - qualityBias * 1.1 + randInt(-3, 8), 2.4, 38).toFixed(1));

      offers.push({
        id: `offer_feat_${fixture.week}`,
        raceId: `race_feat_${career.season}_${fixture.week}`,
        raceName: fixture.featureRaceName,
        raceClass: fixture.featureRaceClass,
        courseId: cid,
        distance: dist,
        purseHKD: fixture.featurePurseHKD || CLASS_PURSE_HKD[fixture.featureRaceClass],
        weather,
        going,
        horse,
        trainer: topTrainer,
        draw,
        fieldSize,
        baseWeightLbs: fixture.featureRaceClass === 'G1' ? 126 : baseWeight,
        winOdds: odds,
        tacticInstruction: tacticForStyle(horse.runningStyle),
        expectedFinish: odds < 6 ? 3 : 5,
        isMajorFeature: true,
      });
      hkOfferCount = Math.max(0, hkOfferCount - 1);
    }
  }

  // 2. Generate regular HK handicap rides
  for (let i = 0; i < hkOfferCount; i++) {
    const trainer = weightedTrainers[(i + (offers.length > 0 ? 1 : 0)) % weightedTrainers.length];
    const unlocked = getUnlockedClasses(career.reputation, career.totalWins, trainer.trust, difficulty);

    // Filter to classes this trainer can offer (exclude G1 for regular non-feature races)
    const classOrder: RaceClass[] = ['C5', 'C4', 'C3', 'C2', 'C1', 'G3', 'G2'];
    const minIdx = classOrder.indexOf(trainer.minClass === 'G1' ? 'C3' : trainer.minClass);
    const maxIdx = classOrder.indexOf(trainer.maxClass === 'G1' ? 'C1' : trainer.maxClass);
    const eligible = unlocked.filter((c) => {
      const idx = classOrder.indexOf(c);
      return idx !== -1 && idx >= minIdx && idx <= maxIdx;
    });
    const chosenClass = eligible.length > 0 ? eligible[eligible.length - 1 - (Math.random() < 0.45 && eligible.length > 1 ? 1 : 0)] : 'C5';

    const useSecondary = fixture.secondaryCourse && Math.random() < 0.35;
    const courseId = useSecondary ? fixture.secondaryCourse! : fixture.primaryCourse;
    const dist = pick(DISTANCES_BY_COURSE[courseId]);
    const { weather, going } = getWeather(courseId);

    // Apprentice early rides tend to be weaker horses (negative qualityBias) unless trainer trust is high!
    const earlyPenalty = career.totalWins < 10 ? -6 : career.totalWins < 25 ? -2 : 0;
    const trustBonus = Math.floor((trainer.trust - 35) / 12);
    const qualityBias = earlyPenalty + trustBonus + mountQualityShift + randInt(-3, 4);

    const horse = generateHorseForClass(chosenClass, dist, trainer, usedNames, qualityBias);
    const fieldSize = courseId === 'happy_valley' ? 10 : 12;
    const draw = randInt(1, fieldSize);
    const [minR, maxR] = CLASS_RATING_RANGE[chosenClass];
    const relRating = (horse.rating - minR) / Math.max(1, maxR - minR);
    const baseWeight = Math.round(115 + relRating * 18); // 115 - 133 lbs authentic HK handicap
    const odds = Number(clamp(24 - relRating * 16 - trustBonus * 1.3 + randInt(-2, 7), 2.8, 55).toFixed(1));

    const raceTitles: Record<RacecourseId, string[]> = {
      shatin_turf: ['獅子山讓賽', '吐露港讓賽', '城門河讓賽', '馬鞍山讓賽', '沙田嶺讓賽'],
      shatin_awt: ['全天候大埔讓賽', '火炭泥地讓賽', '彭福公園讓賽', '泥地快馬讓賽'],
      happy_valley: ['黃泥涌讓賽', '銅鑼灣夜賽讓賽', '摩理臣山讓賽', '灣仔峽讓賽', '堅尼地城讓賽'],
      tokyo: ['東京盃'],
      longchamp: ['隆尚錦標'],
      ascot: ['雅士谷錦標'],
    };

    offers.push({
      id: `offer_${fixture.week}_${i}`,
      raceId: `race_${career.season}_${fixture.week}_${i}`,
      raceName: pick(raceTitles[courseId]),
      raceClass: chosenClass,
      courseId,
      distance: dist,
      purseHKD: CLASS_PURSE_HKD[chosenClass],
      weather,
      going,
      horse,
      trainer,
      draw,
      fieldSize,
      baseWeightLbs: baseWeight,
      winOdds: odds,
      tacticInstruction: tacticForStyle(horse.runningStyle),
      expectedFinish: odds < 6 ? 3 : odds < 12 ? 5 : 7,
    });
  }

  // 3. Check International G1 Invitation (Japan Cup, Arc, Royal Ascot)
  if (fixture.internationalInvite) {
    const inv = fixture.internationalInvite;
    const invTrainer = career.trainers.find((t) => t.id === inv.trainerId);
    if (
      invTrainer &&
      career.reputation >= Math.round(inv.minReputation * invReqMult) &&
      career.totalWins >= Math.round(inv.minWins * invReqMult)
    ) {
      const { weather, going } = rollWeatherAndGoing(fixture.week, inv.courseId, false);
      const horse = generateHorseForClass('G1', inv.distance, invTrainer, usedNames, 5);
      horse.isOverseasStar = true;
      const draw = randInt(1, 12);
      offers.unshift({
        id: `offer_intl_${fixture.week}`,
        raceId: `race_intl_${career.season}_${fixture.week}`,
        raceName: inv.raceName,
        raceClass: 'G1',
        courseId: inv.courseId,
        distance: inv.distance,
        purseHKD: inv.purseHKD,
        weather,
        going,
        horse,
        trainer: invTrainer,
        draw,
        fieldSize: 12,
        baseWeightLbs: 126,
        winOdds: Number(clamp(5.5 + randInt(-2, 6), 2.5, 16).toFixed(1)),
        tacticInstruction: tacticForStyle(horse.runningStyle),
        expectedFinish: 4,
        isInternationalInvite: true,
        isMajorFeature: true,
      });
    }
  }

  return offers;
}

/**
 * 根據選定的策騎聘約，生成同場所有參戰馬匹與對手騎師（含真實評分、負磅、減磅與檔位排位表）
 */
export function buildActiveRaceConfig(offer: RideOffer, career: CareerState): ActiveRaceConfig {
  const course = RACECOURSES[offer.courseId];
  const usedNames = new Set<string>([offer.horse.name]);
  const usedJockeys = new Set<string>([career.jockeyName]);
  const runners: RaceRunner[] = [];

  const playerClaim = offer.raceClass === 'G1' ? 0 : getApprenticeClaim(career.totalWins);
  const playerCarried = Math.max(105, offer.baseWeightLbs - playerClaim);

  const slots = Array.from({ length: offer.fieldSize }, (_, idx) => idx + 1);
  // Shuffle cloth numbers
  const draws = [...slots].sort(() => Math.random() - 0.5);
  // Place player at offer.draw
  const playerIdx = draws.indexOf(offer.draw);
  if (playerIdx !== -1) {
    draws.splice(playerIdx, 1);
  }

  const playerCloth = randInt(1, offer.fieldSize);
  const otherCloths = slots.filter((n) => n !== playerCloth);

  runners.push({
    id: 'player',
    clothNumber: playerCloth,
    draw: offer.draw,
    isPlayer: true,
    horse: offer.horse,
    jockeyName: career.jockeyName,
    jockeyStats: { ...career.stats },
    carriedWeightLbs: playerCarried,
    claimLbs: playerClaim,
    winOdds: offer.winOdds,
  });

  // Opponent jockey strength scales with race class (even Class 5 HK riders are competitive pros)
  const classBaseJockey: Record<RaceClass, number> = {
    C5: 68,
    C4: 74,
    C3: 79,
    C2: 83,
    C1: 87,
    G3: 89,
    G2: 91,
    G1: 94,
  };
  const difficulty: GameDifficulty = career.difficulty || 'normal';
  const rivalJockeyShift = difficulty === 'easy' ? -6 : difficulty === 'hard' ? 5 : 0;
  const rivalHorseShift = difficulty === 'easy' ? -2 : difficulty === 'hard' ? 2 : 0;
  const rivalBase = classBaseJockey[offer.raceClass] + rivalJockeyShift;

  // Build balanced authentic tactical running-style roster (front / stalker / midfield / closer)
  const baseStylePool: RunningStyle[] =
    otherCloths.length <= 9
      ? ['front', 'front', 'stalker', 'stalker', 'stalker', 'midfield', 'midfield', 'closer', 'closer']
      : ['front', 'front', 'front', 'stalker', 'stalker', 'stalker', 'midfield', 'midfield', 'midfield', 'closer', 'closer'];
  const shuffledStyles = [...baseStylePool].sort(() => Math.random() - 0.5);

  otherCloths.forEach((cloth, idx) => {
    const trainer = pick(career.trainers.filter((t) => (offer.isInternationalInvite ? true : t.region === 'HK')));
    const bias = (idx < 3 ? 5 : idx < 6 ? 2 : -2) + rivalHorseShift;
    const assignedStyle = shuffledStyles[idx % shuffledStyles.length];
    const rivalHorse = generateHorseForClass(
      offer.raceClass,
      offer.distance,
      trainer,
      usedNames,
      bias,
      assignedStyle
    );

    let jName = pick(RIVAL_JOCKEYS);
    let tries = 0;
    while (usedJockeys.has(jName) && tries < 20) {
      jName = pick(RIVAL_JOCKEYS);
      tries++;
    }
    usedJockeys.add(jName);

    const jStats: JockeyStats = {
      gate: clamp(rivalBase + randInt(-9, 8), 45, 97),
      pace: clamp(rivalBase + randInt(-9, 8), 45, 97),
      whip: clamp(rivalBase + randInt(-9, 8), 45, 97),
      balance: clamp(rivalBase + randInt(-9, 8), 45, 97),
      positioning: clamp(rivalBase + randInt(-9, 8), 45, 97),
      affinity: clamp(rivalBase + randInt(-9, 8), 45, 97),
    };

    const [minR, maxR] = CLASS_RATING_RANGE[offer.raceClass];
    const rel = (rivalHorse.rating - minR) / Math.max(1, maxR - minR);
    const weight = offer.raceClass === 'G1' ? 126 : Math.round(115 + rel * 18);
    const odds = Number(clamp(22 - rel * 16 + randInt(-2, 6), 1.9, 68).toFixed(1));

    runners.push({
      id: `ai_${cloth}`,
      clothNumber: cloth,
      draw: draws[idx] ?? idx + 1,
      isPlayer: false,
      horse: rivalHorse,
      jockeyName: jName,
      jockeyStats: jStats,
      carriedWeightLbs: weight,
      claimLbs: 0,
      winOdds: odds,
    });
  });

  runners.sort((a, b) => a.clothNumber - b.clothNumber);

  const windSpeedMps =
    offer.weather === 'overcast_wind'
      ? 7.5
      : offer.weather === 'heavy_rain' || offer.weather === 'night_rain'
      ? 5.0
      : 1.8;

  return {
    offer,
    runners,
    course,
    weather: offer.weather,
    going: offer.going,
    windSpeedMps,
    difficulty,
  };
}

/**
 * 建立不計入正式生涯戰績的「3D 賽道實戰試騎」配置（讓玩家隨時體驗六大真實賽道與天氣）
 */
export function buildTrialRaceConfig(
  courseId: RacecourseId,
  career: CareerState
): ActiveRaceConfig {
  const course = RACECOURSES[courseId];
  const isOverseas = courseId === 'tokyo' || courseId === 'longchamp' || courseId === 'ascot';
  const raceClass: RaceClass = isOverseas ? 'G1' : courseId === 'happy_valley' ? 'C3' : 'C2';
  const distance = isOverseas ? 2400 : courseId === 'happy_valley' ? 1650 : 1600;
  const trainer =
    career.trainers.find((t) => t.preferredCourse === courseId) || career.trainers[0];
  const { weather, going } = rollWeatherAndGoing(
    courseId === 'longchamp' ? 4 : courseId === 'tokyo' ? 10 : 12,
    courseId,
    course.isNight
  );

  const usedNames = new Set<string>();
  const horse = generateHorseForClass(raceClass, distance, trainer, usedNames, 2);
  const trialNames: Record<RacecourseId, string> = {
    shatin_turf: '沙田草地實戰模擬試閘',
    shatin_awt: '沙田全天候泥地試閘',
    happy_valley: '跑馬地夜賽實戰試騎',
    tokyo: '日本盃賽道實景試騎 (2400m)',
    longchamp: '凱旋門賽道實景試騎 (2400m)',
    ascot: '皇家雅士谷賽道實景試騎 (2400m)',
  };

  const offer: RideOffer = {
    id: `trial_${courseId}_${Date.now()}`,
    raceId: `trial_${courseId}`,
    raceName: trialNames[courseId],
    raceClass,
    courseId,
    distance,
    purseHKD: CLASS_PURSE_HKD[raceClass],
    weather,
    going,
    horse,
    trainer,
    draw: randInt(2, 8),
    fieldSize: courseId === 'happy_valley' ? 10 : 12,
    baseWeightLbs: 124,
    winOdds: 6.5,
    tacticInstruction: tacticForStyle(horse.runningStyle),
    expectedFinish: 4,
    isInternationalInvite: isOverseas,
  };

  const cfg = buildActiveRaceConfig(offer, career);
  return { ...cfg, isTrial: true };
}

