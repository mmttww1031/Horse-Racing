export type RacecourseId =
  | 'shatin_turf'
  | 'shatin_awt'
  | 'happy_valley'
  | 'tokyo'
  | 'longchamp'
  | 'ascot';

export type SurfaceType = 'turf' | 'dirt';

export type WeatherType =
  | 'clear'
  | 'overcast_wind'
  | 'light_rain'
  | 'heavy_rain'
  | 'night_clear'
  | 'night_rain';

export type GoingType =
  | 'good_to_firm'
  | 'good'
  | 'yielding'
  | 'soft'
  | 'standard_dirt'
  | 'muddy_dirt';

export type RaceClass = 'C5' | 'C4' | 'C3' | 'C2' | 'C1' | 'G3' | 'G2' | 'G1';

export type RunningStyle = 'front' | 'stalker' | 'midfield' | 'closer';

export type SilkPattern = 'stripes' | 'sash' | 'diamonds' | 'hoops' | 'chevron' | 'star';

export type CoatColor = 'bay' | 'dark_bay' | 'chestnut' | 'grey' | 'black' | 'roan';

export type TacticInstruction = 'lead' | 'stalk' | 'cover_mid' | 'close_late';

export type JockeyArchetype = 'pace_master' | 'sprint_finisher' | 'balanced';

export type GameDifficulty = 'easy' | 'normal' | 'hard';

export interface JockeyStats {
  gate: number;        // 出閘反應 (35-99)
  pace: number;        // 步速判斷 (35-99)
  whip: number;        // 催策推騎 (35-99)
  balance: number;     // 平衡走位 (35-99)
  positioning: number; // 走位意識 (35-99)
  affinity: number;    // 馬匹親和 (35-99)
}

export interface TrophyRecord {
  id: string;
  season: number;
  week: number;
  raceName: string;
  raceClass: RaceClass;
  courseId: RacecourseId;
  horseName: string;
  finishTime: number;
  dateLabel: string;
}

export interface PastRaceSummary {
  season: number;
  week: number;
  dateLabel: string;
  raceName: string;
  raceClass: RaceClass;
  courseName: string;
  distance: number;
  horseName: string;
  horseRating: number;
  position: number;
  fieldSize: number;
  finishTime: number;
  prizeWon: number;
  ratingDelta: number;
}

export interface TrainerRelation {
  id: string;
  name: string;
  englishName: string;
  title: string;
  region: 'HK' | 'JP' | 'FR' | 'UK';
  specialty: string;
  preferredCourse: RacecourseId;
  preferredTactic: TacticInstruction;
  trust: number; // 0 - 100
  minClass: RaceClass;
  maxClass: RaceClass;
  silkPrimary: string;
  silkSecondary: string;
  silkPattern: SilkPattern;
  winsTogether: number;
  ridesTogether: number;
  bio: string;
}

export interface HorseData {
  id: string;
  name: string;
  age: number;
  rating: number;         // HK Rating: 25 - 135
  raceClass: RaceClass;
  coat: CoatColor;
  speed: number;          // 速度上限 40-99
  kick: number;           // 直路爆發 40-99
  stamina: number;        // 氣量耐力 40-99
  goingAptitude: number;  // 變化地/泥地適應 40-99
  runningStyle: RunningStyle;
  preferredDistance: number;
  trainerId: string;
  ownerName: string;
  silkPrimary: string;
  silkSecondary: string;
  silkPattern: SilkPattern;
  recentForm: number[];   // Last 4 finishes
  isOverseasStar?: boolean;
}

export interface RideOffer {
  id: string;
  raceId: string;
  raceName: string;
  raceClass: RaceClass;
  courseId: RacecourseId;
  distance: number;
  purseHKD: number;
  weather: WeatherType;
  going: GoingType;
  horse: HorseData;
  trainer: TrainerRelation;
  draw: number;
  fieldSize: number;
  baseWeightLbs: number;
  winOdds: number;
  tacticInstruction: TacticInstruction;
  expectedFinish: number; // e.g. Top 5 or Top 3
  isInternationalInvite?: boolean;
  isMajorFeature?: boolean;
}

export interface CalendarFixture {
  week: number; // 1 - 32
  monthLabel: string;
  dateLabel: string;
  meetingName: string;
  primaryCourse: RacecourseId;
  secondaryCourse?: RacecourseId; // e.g. Sha Tin Turf + AWT mixed meeting
  isNightMeeting: boolean;
  featureRaceName?: string;
  featureRaceClass?: RaceClass;
  featureDistance?: number;
  featurePurseHKD?: number;
  internationalInvite?: {
    raceName: string;
    courseId: RacecourseId;
    distance: number;
    purseHKD: number;
    minReputation: number;
    minWins: number;
    trainerId: string;
    description: string;
  };
}

export interface RacecourseSpec {
  id: RacecourseId;
  name: string;
  region: string;
  surface: SurfaceType;
  direction: 1 | -1; // 1 = Right-handed (Clockwise), -1 = Left-handed (Counter-clockwise, e.g. Tokyo)
  circumferenceM: number;
  straightLengthM: number;
  trackWidthM: number;
  isNight: boolean;
  sceneryStyle: 'shatin' | 'happy_valley' | 'tokyo' | 'longchamp' | 'ascot';
  elevationPeakM: number;
  hasFalseStraight?: boolean;
  tacticalNote: string;
  characteristics: string[];
}

export interface RaceRunner {
  id: string;
  clothNumber: number;
  draw: number;
  isPlayer: boolean;
  horse: HorseData;
  jockeyName: string;
  jockeyStats: JockeyStats;
  carriedWeightLbs: number; // After apprentice claim
  claimLbs: number;
  winOdds: number;
}

export interface ActiveRaceConfig {
  offer: RideOffer;
  runners: RaceRunner[];
  course: RacecourseSpec;
  weather: WeatherType;
  going: GoingType;
  windSpeedMps: number; // Positive = headwind on home straight
  difficulty?: GameDifficulty;
  isTrial?: boolean;
}

export type CameraMode = 'chase' | 'tactical' | 'jockey' | 'broadcast' | 'tv_director';

export interface LiveRaceTelemetry {
  phase: 'countdown' | 'gate_ready' | 'racing' | 'photo_finish' | 'finished';
  countdownVal: number;
  gateCursor: number; // 0..1 oscillating bar for gate start
  gateBreakGrade: 'perfect' | 'good' | 'slow' | null;
  elapsedSec: number;
  distanceCoveredM: number;
  distanceRemainingM: number;
  totalDistanceM: number;
  position: number;
  fieldSize: number;
  speedKmh: number;
  staminaPct: number;        // 0-100
  anaerobicReservePct: number; // 0-100 sprint surge reserve
  paceLevel: number;         // 0=Hold, 1=Steady, 2=Urge, 3=Drive
  isDrafting: boolean;
  isBoxedIn: boolean;
  isCrouching: boolean;
  laneNormalized: number;    // 0 (inside rail) to 1 (outside)
  whipCooldownPct: number;   // 0 ready, 100 cooling
  whipSweetSpot: boolean;
  whipCount: number;
  whipWarning: boolean;
  minorBumpCount: number;
  severeInterferenceCount: number;
  cameraMode: CameraMode;
  calloutText: string;
  standings: {
    clothNumber: number;
    name: string;
    isPlayer: boolean;
    gapLengths: number;
    progress: number;
    laneNorm: number;
    silkPrimary: string;
  }[];
}

export interface RunnerFinishEntry {
  clothNumber: number;
  horseName: string;
  jockeyName: string;
  isPlayer: boolean;
  position: number;
  finishTime: number;
  marginText: string;
  winOdds: number;
  rating: number;
  silkPrimary: string;
  silkSecondary: string;
}

export interface RaceResult {
  offer: RideOffer;
  playerPosition: number;
  demotedFromPosition?: number;
  fieldSize: number;
  finishTime: number;
  sectionalSplits: number[]; // per 400m
  final400mTime: number;
  gateBreakGrade: 'perfect' | 'good' | 'slow';
  draftingSeconds: number;
  draftingRatioPct: number;
  extraCornerMeters: number;
  whipCount: number;
  whipPenalty: boolean;
  minorBumpCount: number;
  severeInterferenceCount: number;
  stewardRuling: 'none' | 'reprimand' | 'demoted';
  stewardSummary: string;
  stewardFineHKD: number;
  tacticMet: boolean;
  tacticSummary: string;
  prizeMoneyShareHKD: number;
  reputationDelta: number;
  trainerTrustDelta: number;
  statDeltas: Partial<JockeyStats>;
  statXpGains?: Partial<JockeyStats>;
  standings: RunnerFinishEntry[];
  newMilestoneText?: string;
}

export interface ReplayRunnerSample {
  distanceM: number;
  laneM: number;
  lateralVel: number;
  speedMps: number;
  gallopPhase: number;
  whipAnim: number;
  bumpRoll: number;
  isCrouching: boolean;
  paceLevel: number;
}

export interface ReplayFrame {
  t: number; // elapsedSec
  whipFlash: number;
  collisionImpact: number;
  calloutText: string;
  runners: ReplayRunnerSample[];
}

export interface ReplayData {
  config: ActiveRaceConfig;
  frames: ReplayFrame[];
  durationSec: number;
}

export interface MilestoneNotification {
  id: string;
  category: 'class_unlock' | 'claim_drop' | 'overseas_unlock' | 'age_milestone';
  badge: string;
  title: string;
  description: string;
}

export interface CareerState {
  id: string;
  jockeyName: string;
  age: number; // Starts at 18, +1 per season
  retired: boolean;
  retiredSeason?: number;
  retiredAge?: number;
  difficulty: GameDifficulty;
  archetype: JockeyArchetype;
  mentorTrainerId: string;
  season: number;
  week: number; // 1..32
  actionPoints: number; // 2 per week
  energy: number; // 0..100
  reputation: number; // 0..1000
  peakReputation: number;
  totalRides: number;
  totalWins: number;
  totalSeconds: number;
  totalThirds: number;
  seasonWins: number;
  seasonRides: number;
  totalEarningsHKD: number;
  stats: JockeyStats;
  statProgress: JockeyStats; // 0..99 mastery XP toward next +1 point
  trainers: TrainerRelation[];
  trophies: TrophyRecord[];
  recentHistory: PastRaceSummary[];
  weeklyOffers: RideOffer[];
  weeklyLog: string[];
  unlockedClassesNotified: RaceClass[];
  overseasNotified: boolean;
  pendingMilestones: MilestoneNotification[];
  hasCompletedRaceThisWeek: boolean;
  trackworkBonusTrainerId: string | null;
  seasonSummaryReady: boolean;
}

export function getApprenticeClaim(totalWins: number): number {
  if (totalWins < 20) return 10;
  if (totalWins < 45) return 7;
  if (totalWins < 70) return 5;
  if (totalWins < 95) return 3;
  return 0;
}

export function getJockeyTitle(totalWins: number, reputation: number, trophiesCount: number): string {
  if (reputation >= 820 && trophiesCount >= 3) return '世界級殿堂騎師';
  if (reputation >= 600 && totalWins >= 95) return '香港冠軍騎師';
  if (totalWins >= 95) return '正式大師傅騎師';
  if (totalWins >= 70) return '資深見習騎師（減3磅）';
  if (totalWins >= 45) return '進階見習騎師（減5磅）';
  if (totalWins >= 20) return '見習騎師（減7磅）';
  return '新晉見習騎師（減10磅）';
}

export function getRaceClassLabel(cls: RaceClass): string {
  const map: Record<RaceClass, string> = {
    C5: '第五班讓賽',
    C4: '第四班讓賽',
    C3: '第三班讓賽',
    C2: '第二班讓賽',
    C1: '第一班讓賽',
    G3: '國際三級賽 G3',
    G2: '國際二級賽 G2',
    G1: '國際一級賽 G1',
  };
  return map[cls];
}

export function getWeatherLabel(weather: WeatherType): string {
  const map: Record<WeatherType, string> = {
    clear: '晴朗',
    overcast_wind: '多雲強風',
    light_rain: '微雨',
    heavy_rain: '大雨',
    night_clear: '夜賽晴朗',
    night_rain: '夜賽驟雨',
  };
  return map[weather];
}

export function getGoingLabel(going: GoingType): string {
  const map: Record<GoingType, string> = {
    good_to_firm: '好至快地',
    good: '好地',
    yielding: '好至黏地',
    soft: '軟地',
    standard_dirt: '全天候好地',
    muddy_dirt: '泥地濕慢',
  };
  return map[going];
}

export function getRunningStyleLabel(style: RunningStyle): string {
  const map: Record<RunningStyle, string> = {
    front: '領放',
    stalker: '前置',
    midfield: '居中',
    closer: '後上',
  };
  return map[style];
}

export function getTacticLabel(tactic: TacticInstruction): string {
  const map: Record<TacticInstruction, string> = {
    lead: '出閘搶放領先，主導步速',
    stalk: '緊守前疊二、三位，入直路發力',
    cover_mid: '居中貼欄尋遮擋，省力留待末段',
    close_late: '早段放鬆留後，直路移出外疊衝刺',
  };
  return map[tactic];
}

export function getDifficultyLabel(difficulty?: GameDifficulty): string {
  switch (difficulty) {
    case 'easy':
      return '容易';
    case 'hard':
      return '困難';
    case 'normal':
    default:
      return '正常';
  }
}

export function getCoatLabel(coat: CoatColor): string {
  const map: Record<CoatColor, string> = {
    bay: '棗色',
    dark_bay: '深棗色',
    chestnut: '栗色',
    grey: '灰色',
    black: '黑色',
    roan: '沙毛',
  };
  return map[coat];
}
