import {
  CareerState,
  GameDifficulty,
  JockeyArchetype,
  JockeyStats,
  MilestoneNotification,
  RaceClass,
  RaceResult,
  TrophyRecord,
  getApprenticeClaim,
  getDifficultyLabel,
  getRaceClassLabel,
} from '../types/game';
import { HK_SEASON_CALENDAR } from '../data/calendar';
import { INITIAL_TRAINERS, generateWeeklyOffers, getUnlockedClasses } from '../data/trainersAndHorses';
import { RACECOURSES } from '../data/racecourses';

const STORAGE_KEY = 'hk_jockey_career_v1';
const IDB_NAME = 'hk_jockey_career_db';
const IDB_STORE = 'saves';
const IDB_KEY = 'current';

const ZERO_PROGRESS: JockeyStats = {
  gate: 0,
  pace: 0,
  whip: 0,
  balance: 0,
  positioning: 0,
  affinity: 0,
};

const STAT_LABELS: Record<keyof JockeyStats, string> = {
  gate: '出閘反應',
  pace: '步速判斷',
  whip: '催策推騎',
  balance: '平衡走位',
  positioning: '走位意識',
  affinity: '馬匹親和',
};

const CLASS_MILESTONE_DESC: Record<RaceClass, string> = {
  C5: '獲發見習騎師牌照，正式從第五班賽事起步。',
  C4: '你的策騎表現贏得練馬師認可，第四班賽事首次向你發出策騎邀請，坐騎評分與獎金全面躍升！',
  C3: '累積足夠實戰口碑，正式獲准出戰第三班中堅賽事，將與更多實力戰駒合作！',
  C2: '憑藉出色走位與戰績，第二班高班讓賽首次啟用你，邁向香港一線騎師行列！',
  C1: '晉身香港頂尖第一班賽事殿堂！大賽陣營開始將重頭戲帥印交到你手中！',
  G3: '獲准披甲出戰國際三級賽 G3！正式躋身香港級際賽主力騎師圈！',
  G2: '國際二級賽 G2 首次向你敞開大門，離香港國際賽與馬王寶座僅一步之遙！',
  G1: '殿堂級肯定！你已獲得國際一級賽 G1 出賽資格，有權問鼎香港打吡、香港盃與世界級錦標！',
};

function openCareerDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIndexedDbSave(serialized: string): Promise<void> {
  const db = await openCareerDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(serialized, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB mirror failures gracefully
  } finally {
    db.close();
  }
}

async function deleteIndexedDbSave(): Promise<void> {
  const db = await openCareerDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export function migrateCareerState(raw: unknown): CareerState | null {
  try {
    const parsed = raw as Partial<CareerState> | null;
    if (!parsed || !parsed.jockeyName || !Array.isArray(parsed.trainers) || !parsed.stats) {
      return null;
    }
    const maxHkTrust = Math.max(
      0,
      ...parsed.trainers.filter((t) => t.region === 'HK').map((t) => t.trust)
    );
    const rep = typeof parsed.reputation === 'number' ? parsed.reputation : 25;
    const wins = typeof parsed.totalWins === 'number' ? parsed.totalWins : 0;
    const season = typeof parsed.season === 'number' ? parsed.season : 1;
    const diff: GameDifficulty =
      parsed.difficulty === 'easy' || parsed.difficulty === 'hard' || parsed.difficulty === 'normal'
        ? parsed.difficulty
        : 'normal';
    const invReqMult = diff === 'easy' ? 0.8 : diff === 'hard' ? 1.1 : 1.0;

    return {
      ...(parsed as CareerState),
      difficulty: diff,
      age: typeof parsed.age === 'number' ? parsed.age : 18 + Math.max(0, season - 1),
      retired: Boolean(parsed.retired),
      peakReputation: Math.max(parsed.peakReputation ?? 0, rep),
      statProgress: parsed.statProgress
        ? { ...ZERO_PROGRESS, ...parsed.statProgress }
        : { ...ZERO_PROGRESS },
      unlockedClassesNotified: Array.isArray(parsed.unlockedClassesNotified)
        ? parsed.unlockedClassesNotified
        : getUnlockedClasses(rep, wins, maxHkTrust, diff),
      overseasNotified:
        typeof parsed.overseasNotified === 'boolean'
          ? parsed.overseasNotified
          : rep >= Math.round(650 * invReqMult) && wins >= Math.round(60 * invReqMult),
      pendingMilestones: Array.isArray(parsed.pendingMilestones) ? parsed.pendingMilestones : [],
    };
  } catch {
    return null;
  }
}

export function loadSavedCareer(): CareerState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return migrateCareerState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function recoverCareerFromIndexedDb(): Promise<CareerState | null> {
  const db = await openCareerDb();
  if (!db) return null;
  try {
    const raw = await new Promise<string | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    });
    if (!raw) return null;
    const migrated = migrateCareerState(JSON.parse(raw));
    if (migrated) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      } catch {
        // Ignore quota limits
      }
    }
    return migrated;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export function saveCareer(career: CareerState): void {
  try {
    const serialized = JSON.stringify(career);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    void writeIndexedDbSave(serialized);
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearSavedCareer(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    void deleteIndexedDbSave();
  } catch {
    // Ignore
  }
}

export function exportCareerJson(career: CareerState): string {
  return JSON.stringify(career, null, 2);
}

export function importCareerJson(jsonStr: string): CareerState | null {
  try {
    const migrated = migrateCareerState(JSON.parse(jsonStr));
    if (migrated) {
      saveCareer(migrated);
    }
    return migrated;
  } catch {
    return null;
  }
}

function clampStat(v: number): number {
  return Math.max(35, Math.min(99, Math.round(v)));
}

function getStatGrowthMultiplier(currentVal: number): number {
  if (currentVal >= 90) return 0.28;
  if (currentVal >= 78) return 0.45;
  if (currentVal >= 62) return 0.68;
  return 1.0;
}

function getDifficultyXpMultiplier(difficulty: GameDifficulty = 'normal'): number {
  if (difficulty === 'easy') return 1.32;
  if (difficulty === 'hard') return 0.8;
  return 1.0;
}

/**
 * Diminishing-returns mastery XP accumulator so jockey stats grow steadily across multiple seasons.
 */
function applyStatXp(
  stats: JockeyStats,
  progress: JockeyStats,
  key: keyof JockeyStats,
  rawXp: number,
  difficulty: GameDifficulty = 'normal'
): { pointsGained: number; xpApplied: number } {
  if (rawXp <= 0 || stats[key] >= 99) {
    return { pointsGained: 0, xpApplied: 0 };
  }
  const scaledXp = Math.max(
    4,
    Math.round(rawXp * getStatGrowthMultiplier(stats[key]) * getDifficultyXpMultiplier(difficulty))
  );
  let acc = (progress[key] || 0) + scaledXp;
  let gained = 0;
  while (acc >= 100 && stats[key] < 99) {
    acc -= 100;
    stats[key] = clampStat(stats[key] + 1);
    gained++;
  }
  if (stats[key] >= 99) acc = 0;
  progress[key] = acc;
  return { pointsGained: gained, xpApplied: scaledXp };
}

function detectAndQueueMilestones(next: CareerState, prevClaim?: number): void {
  const diff: GameDifficulty = next.difficulty || 'normal';
  const maxHkTrust = Math.max(
    0,
    ...next.trainers.filter((t) => t.region === 'HK').map((t) => t.trust)
  );
  const currentlyUnlocked = getUnlockedClasses(next.reputation, next.totalWins, maxHkTrust, diff);
  const notifiedSet = new Set(next.unlockedClassesNotified);

  currentlyUnlocked.forEach((cls) => {
    if (!notifiedSet.has(cls)) {
      notifiedSet.add(cls);
      const label = getRaceClassLabel(cls);
      next.pendingMilestones.push({
        id: `cls_${cls}_${Date.now()}`,
        category: 'class_unlock',
        badge: `${cls} 班次解鎖`,
        title: `${label}首次啟用你！`,
        description: CLASS_MILESTONE_DESC[cls],
      });
      next.weeklyLog.unshift(`生涯突破：${label}首次向你開放策騎聘約！`);
    }
  });
  next.unlockedClassesNotified = Array.from(notifiedSet);

  const invReqMult = diff === 'easy' ? 0.8 : diff === 'hard' ? 1.1 : 1.0;
  if (
    !next.overseasNotified &&
    next.reputation >= Math.round(650 * invReqMult) &&
    next.totalWins >= Math.round(60 * invReqMult)
  ) {
    next.overseasNotified = true;
    next.pendingMilestones.push({
      id: `overseas_${Date.now()}`,
      category: 'overseas_unlock',
      badge: '國際舞台召喚',
      title: '獲得海外一級賽遠征邀請資格！',
      description:
        '你在香港賽場的出色表現已揚威海外！今後於 10 月、11 月及 6 月大賽週，將獲日本、法國及英國頂尖馬房邀請出戰一級賽。',
    });
    next.weeklyLog.unshift('重大里程碑：正式達到海外國際一級賽遠征邀請門檻！');
  }

  if (typeof prevClaim === 'number') {
    const newClaim = getApprenticeClaim(next.totalWins);
    if (newClaim < prevClaim) {
      next.pendingMilestones.push({
        id: `claim_${newClaim}_${Date.now()}`,
        category: 'claim_drop',
        badge: newClaim === 0 ? '見習畢業典禮' : `見習減磅調整 (-${newClaim} 磅)`,
        title:
          newClaim === 0
            ? '榮升香港正式大師傅騎師！'
            : `突破 ${next.totalWins} 勝！見習減磅改為減 ${newClaim} 磅`,
        description:
          newClaim === 0
            ? '累積勝出 95 場頭馬，正式告別見習生身份成為香港馬壇大師傅，擁有與頂級外籍好手平磅決戰的榮譽資格！'
            : `憑著 ${next.totalWins} 場精彩頭馬，香港賽馬會按例將你的受讓減磅由 -${prevClaim} 磅調整為 -${newClaim} 磅，代表你正一步步蛻變為成熟主力騎師。`,
      });
    }
  }
}

export function createNewCareer(
  jockeyName: string,
  archetype: JockeyArchetype,
  mentorTrainerId: string,
  difficulty: GameDifficulty = 'normal'
): CareerState {
  const rawBase: JockeyStats =
    archetype === 'pace_master'
      ? { gate: 50, pace: 62, whip: 46, balance: 54, positioning: 58, affinity: 52 }
      : archetype === 'sprint_finisher'
      ? { gate: 54, pace: 48, whip: 62, balance: 56, positioning: 50, affinity: 52 }
      : { gate: 54, pace: 54, whip: 54, balance: 54, positioning: 54, affinity: 54 };

  const statShift = difficulty === 'easy' ? 4 : difficulty === 'hard' ? -3 : 0;
  const baseStats: JockeyStats = {
    gate: clampStat(rawBase.gate + statShift),
    pace: clampStat(rawBase.pace + statShift),
    whip: clampStat(rawBase.whip + statShift),
    balance: clampStat(rawBase.balance + statShift),
    positioning: clampStat(rawBase.positioning + statShift),
    affinity: clampStat(rawBase.affinity + statShift),
  };

  const mentorFloor = difficulty === 'easy' ? 46 : difficulty === 'hard' ? 36 : 42;
  const initRep = difficulty === 'easy' ? 45 : difficulty === 'hard' ? 15 : 25;

  const trainers = INITIAL_TRAINERS.map((t) => ({
    ...t,
    trust: t.id === mentorTrainerId ? Math.max(t.trust, mentorFloor) : t.trust,
  }));

  const initial: CareerState = {
    id: `career_${Date.now()}`,
    jockeyName: jockeyName.trim() || '陳志傑',
    age: 18,
    retired: false,
    difficulty,
    archetype,
    mentorTrainerId,
    season: 1,
    week: 1,
    actionPoints: 2,
    energy: 100,
    reputation: initRep,
    peakReputation: initRep,
    totalRides: 0,
    totalWins: 0,
    totalSeconds: 0,
    totalThirds: 0,
    seasonWins: 0,
    seasonRides: 0,
    totalEarningsHKD: 0,
    stats: baseStats,
    statProgress: { ...ZERO_PROGRESS },
    trainers,
    trophies: [],
    recentHistory: [],
    weeklyOffers: [],
    weeklyLog: [
      `18 歲正式獲發香港賽馬會見習騎師牌照（${getDifficultyLabel(difficulty)}難度），初期享有減 10 磅負磅優勢。`,
      '師傅馬房為你安排了馬季開鑼日首匹第五班實戰坐騎，把握機會爭取升上第四班出賽！',
    ],
    unlockedClassesNotified: ['C5'],
    overseasNotified: false,
    pendingMilestones: [],
    hasCompletedRaceThisWeek: false,
    trackworkBonusTrainerId: null,
    seasonSummaryReady: false,
  };

  initial.weeklyOffers = generateWeeklyOffers(initial, HK_SEASON_CALENDAR[0]);
  saveCareer(initial);
  return initial;
}

export type OffWeekActionType =
  | 'trackwork'
  | 'fitness_drill'
  | 'visit_trainer'
  | 'rest';

export function performOffWeekAction(
  career: CareerState,
  action: OffWeekActionType,
  options?: { trainerId?: string; statFocus?: keyof JockeyStats }
): { updated: CareerState; feedback: string } {
  if (career.retired) {
    return { updated: career, feedback: '騎師生涯已光榮掛靴封存。' };
  }
  if (career.actionPoints <= 0) {
    return { updated: career, feedback: '本週行動點數已用盡，請出賽或推進至下個賽日。' };
  }

  const next: CareerState = {
    ...career,
    actionPoints: career.actionPoints - 1,
    stats: { ...career.stats },
    statProgress: { ...career.statProgress },
    trainers: career.trainers.map((t) => ({ ...t })),
    weeklyLog: [...career.weeklyLog],
    pendingMilestones: [...career.pendingMilestones],
    unlockedClassesNotified: [...career.unlockedClassesNotified],
  };

  let feedback = '';

  const diff: GameDifficulty = career.difficulty || 'normal';
  const trustShift = diff === 'easy' ? 2 : diff === 'hard' ? -1 : 0;

  if (action === 'trackwork') {
    const targetId = options?.trainerId || career.mentorTrainerId;
    const trainer = next.trainers.find((t) => t.id === targetId) || next.trainers[0];
    const trustGain = Math.max(2, 4 + (career.energy >= 50 ? 2 : 0) + trustShift);
    trainer.trust = Math.min(100, trainer.trust + trustGain);
    const affRes = applyStatXp(next.stats, next.statProgress, 'affinity', 20, diff);
    const gateRes = applyStatXp(next.stats, next.statProgress, 'gate', 14, diff);
    next.energy = Math.max(20, next.energy - 18);
    next.trackworkBonusTrainerId = trainer.id;
    const breakthroughs: string[] = [];
    if (affRes.pointsGained > 0) breakthroughs.push(`馬匹親和 +${affRes.pointsGained}`);
    if (gateRes.pointsGained > 0) breakthroughs.push(`出閘反應 +${gateRes.pointsGained}`);
    feedback = `清晨於沙田試閘協助「${trainer.name}」操練，信任度 +${trustGain}（親和熟練 +${affRes.xpApplied} XP）${
      breakthroughs.length > 0 ? `，數值突破：${breakthroughs.join('、')}` : ''
    }！`;
  } else if (action === 'fitness_drill') {
    const focus: keyof JockeyStats = options?.statFocus || 'pace';
    const rawXp = career.energy >= 45 ? 40 : 24;
    const res = applyStatXp(next.stats, next.statProgress, focus, rawXp, diff);
    next.energy = Math.max(15, next.energy - 22);
    feedback =
      res.pointsGained > 0
        ? `完成模擬木馬與專項訓練，「${STAT_LABELS[focus]}」正式突破 +${res.pointsGained} 點（目前 ${next.stats[focus]}）！`
        : `完成「${STAT_LABELS[focus]}」專項訓練，熟練度累積 +${res.xpApplied} XP（目前 ${next.statProgress[focus]}/100）。`;
  } else if (action === 'visit_trainer') {
    const targetId = options?.trainerId || next.trainers[1]?.id || next.trainers[0].id;
    const trainer = next.trainers.find((t) => t.id === targetId) || next.trainers[0];
    const gain = Math.max(3, 5 + trustShift);
    trainer.trust = Math.min(100, trainer.trust + gain);
    const repAdd = diff === 'easy' ? 6 : diff === 'hard' ? 3 : 4;
    next.reputation = Math.min(1000, next.reputation + repAdd);
    next.peakReputation = Math.max(next.peakReputation, next.reputation);
    next.energy = Math.max(25, next.energy - 10);
    feedback = `拜訪「${trainer.name}」與馬主交流賽道心得，信任度 +${gain}、馬壇知名度 +${repAdd}。`;
  } else {
    const recov = diff === 'easy' ? 40 : diff === 'hard' ? 30 : 35;
    next.energy = Math.min(100, next.energy + recov);
    feedback = `充分休息與物理治療恢復狀態，體能回升 +${recov}%。`;
  }

  detectAndQueueMilestones(next);
  next.weeklyLog = [feedback, ...next.weeklyLog].slice(0, 12);
  saveCareer(next);
  return { updated: next, feedback };
}

export function applyRaceResultToCareer(career: CareerState, result: RaceResult): CareerState {
  const diff: GameDifficulty = career.difficulty || 'normal';
  const prevClaim = getApprenticeClaim(career.totalWins);
  const newTotalWins = career.totalWins + (result.playerPosition === 1 ? 1 : 0);
  const newClaim = getApprenticeClaim(newTotalWins);

  const nextStats: JockeyStats = { ...career.stats };
  const nextProgress: JockeyStats = { ...career.statProgress };

  // Apply explicit negative/positive statDeltas first
  (Object.keys(result.statDeltas) as (keyof JockeyStats)[]).forEach((k) => {
    const delta = result.statDeltas[k] || 0;
    if (delta !== 0) {
      nextStats[k] = clampStat(nextStats[k] + delta);
    }
  });

  // Accumulate slowed mastery XP from post-race telemetry; reflect any +1 breakthrough back onto result
  if (result.statXpGains) {
    (Object.keys(result.statXpGains) as (keyof JockeyStats)[]).forEach((k) => {
      const xp = result.statXpGains?.[k] || 0;
      if (xp > 0) {
        const res = applyStatXp(nextStats, nextProgress, k, xp, diff);
        if (res.pointsGained > 0) {
          result.statDeltas[k] = (result.statDeltas[k] || 0) + res.pointsGained;
        }
      }
    });
  }

  const nextTrainers = career.trainers.map((t) => {
    if (t.id !== result.offer.trainer.id) return t;
    return {
      ...t,
      trust: Math.max(0, Math.min(100, t.trust + result.trainerTrustDelta)),
      ridesTogether: t.ridesTogether + 1,
      winsTogether: t.winsTogether + (result.playerPosition === 1 ? 1 : 0),
    };
  });

  const fixture = HK_SEASON_CALENDAR[career.week - 1] || HK_SEASON_CALENDAR[0];
  const nextTrophies: TrophyRecord[] = [...career.trophies];
  const isTrophyRace =
    result.playerPosition === 1 &&
    (result.offer.raceClass === 'G1' ||
      result.offer.raceClass === 'G2' ||
      result.offer.raceClass === 'G3' ||
      result.offer.isMajorFeature);

  if (isTrophyRace) {
    nextTrophies.unshift({
      id: `trophy_${career.season}_${career.week}_${Date.now()}`,
      season: career.season,
      week: career.week,
      raceName: result.offer.raceName,
      raceClass: result.offer.raceClass,
      courseId: result.offer.courseId,
      horseName: result.offer.horse.name,
      finishTime: result.finishTime,
      dateLabel: `第 ${career.season} 季 · ${fixture.dateLabel}`,
    });
  }

  const courseName = RACECOURSES[result.offer.courseId].name;
  const logEntry =
    result.playerPosition === 1
      ? `策騎「${result.offer.horse.name}」於${courseName}勝出《${result.offer.raceName}》！（締速 ${result.finishTime.toFixed(2)} 秒）`
      : `策騎「${result.offer.horse.name}」出戰《${result.offer.raceName}》，取得第 ${result.playerPosition} 名。`;

  const logs = [logEntry, ...career.weeklyLog];
  if (result.stewardRuling === 'demoted') {
    logs.unshift(
      `競賽小組研訊罰則：《${result.offer.raceName}》嚴重影響對手路線，名次被貶至第 ${result.playerPosition} 名並罰款 HK$ ${result.stewardFineHKD.toLocaleString()}。`
    );
  } else if (result.stewardRuling === 'reprimand') {
    logs.unshift(
      `競賽小組警告：《${result.offer.raceName}》變線碰撞幅度過大，被裁定不小心策騎罰款 HK$ ${result.stewardFineHKD.toLocaleString()}。`
    );
  }
  if (newClaim < prevClaim) {
    const milestone =
      newClaim === 0
        ? '恭喜畢業！累積達 95 場頭馬，正式升格香港大師傅騎師！'
        : `里程碑達成！累積 ${newTotalWins} 勝，見習減磅調整為減 ${newClaim} 磅！`;
    logs.unshift(milestone);
    result.newMilestoneText = milestone;
  }

  const nextRep = Math.max(0, Math.min(1000, career.reputation + result.reputationDelta));

  const next: CareerState = {
    ...career,
    actionPoints: Math.max(0, career.actionPoints - 1),
    totalRides: career.totalRides + 1,
    totalWins: newTotalWins,
    totalSeconds: career.totalSeconds + (result.playerPosition === 2 ? 1 : 0),
    totalThirds: career.totalThirds + (result.playerPosition === 3 ? 1 : 0),
    seasonWins: career.seasonWins + (result.playerPosition === 1 ? 1 : 0),
    seasonRides: career.seasonRides + 1,
    totalEarningsHKD: career.totalEarningsHKD + result.prizeMoneyShareHKD,
    reputation: nextRep,
    peakReputation: Math.max(career.peakReputation, nextRep),
    energy: Math.max(25, career.energy - 14),
    stats: nextStats,
    statProgress: nextProgress,
    trainers: nextTrainers,
    trophies: nextTrophies,
    recentHistory: [
      {
        season: career.season,
        week: career.week,
        dateLabel: fixture.dateLabel,
        raceName: result.offer.raceName,
        raceClass: result.offer.raceClass,
        courseName,
        distance: result.offer.distance,
        horseName: result.offer.horse.name,
        horseRating: result.offer.horse.rating,
        position: result.playerPosition,
        fieldSize: result.fieldSize,
        finishTime: result.finishTime,
        prizeWon: result.prizeMoneyShareHKD,
        ratingDelta: result.reputationDelta,
      },
      ...career.recentHistory,
    ].slice(0, 40),
    weeklyOffers: career.weeklyOffers.filter((o) => o.id !== result.offer.id),
    weeklyLog: logs,
    unlockedClassesNotified: [...career.unlockedClassesNotified],
    pendingMilestones: [...career.pendingMilestones],
    hasCompletedRaceThisWeek: true,
    trackworkBonusTrainerId: null,
  };

  detectAndQueueMilestones(next, prevClaim);
  next.weeklyLog = next.weeklyLog.slice(0, 12);

  saveCareer(next);
  return next;
}

export function advanceToNextWeek(career: CareerState): CareerState {
  if (career.retired) return career;

  // End of 32-fixture season -> trigger Season Summary before advancing to Season + 1
  if (career.week >= HK_SEASON_CALENDAR.length && !career.seasonSummaryReady) {
    const flagged: CareerState = {
      ...career,
      seasonSummaryReady: true,
    };
    saveCareer(flagged);
    return flagged;
  }

  const isNewSeason = career.week >= HK_SEASON_CALENDAR.length;
  const nextSeason = isNewSeason ? career.season + 1 : career.season;
  const nextAge = isNewSeason ? career.age + 1 : career.age;
  const nextWeek = isNewSeason ? 1 : career.week + 1;
  const fixture = HK_SEASON_CALENDAR[nextWeek - 1];

  const nextStats: JockeyStats = { ...career.stats };
  const logs = [...career.weeklyLog];
  const pendingMilestones = [...career.pendingMilestones];

  if (isNewSeason) {
    logs.unshift(`第 ${nextSeason} 馬季開鑼（現年 ${nextAge} 歲）！迎接新一季香港大賽與國際賽事挑戰。`);

    // Natural age-related physical decline from age 32 onward
    if (nextAge >= 32) {
      const reflexPool: (keyof JockeyStats)[] = ['gate', 'whip', 'balance', 'affinity', 'positioning', 'pace'];
      let dropCount = 0;
      if (nextAge >= 42) dropCount = 6;
      else if (nextAge >= 37) dropCount = 4;
      else dropCount = 2;

      const droppedSummary: string[] = [];
      for (let i = 0; i < dropCount; i++) {
        const key = reflexPool[i % reflexPool.length];
        const amount = nextAge >= 44 && i < 2 ? 2 : 1;
        const prevVal = nextStats[key];
        nextStats[key] = clampStat(prevVal - amount);
        if (nextStats[key] < prevVal) {
          droppedSummary.push(`${STAT_LABELS[key]} -${prevVal - nextStats[key]}`);
        }
      }

      if (droppedSummary.length > 0) {
        logs.unshift(`歲月自然衰退（${nextAge} 歲）：${droppedSummary.join('、')}。`);
      }

      if (nextAge === 32 || nextAge === 38 || nextAge === 43) {
        pendingMilestones.push({
          id: `age_${nextAge}_${Date.now()}`,
          category: 'age_milestone',
          badge: `${nextAge} 歲老將階段`,
          title:
            nextAge === 32
              ? '踏入 32 歲黃金後期，身體機能開始面臨考驗'
              : nextAge === 38
              ? '38 歲資深老將：反應與爆發力逐漸下滑'
              : `${nextAge} 歲高齡騎師：建議考慮擇時光榮掛靴`,
          description:
            nextAge === 32
              ? '隨年齡增長，出閘反應與體能回復會逐季出現輕微自然衰退；可透過專項訓練減緩下滑，或隨時在滿意時刻按下「光榮退休」封存傳奇生涯。'
              : '老將經驗猶在但體格機能明顯衰退，各項核心能力逐年下降。你可繼續策騎堅守沙田，或在榮譽殿堂按下「光榮退休」迎來生涯總結典禮。',
        });
      }
    }
  }

  const baseNext: CareerState = {
    ...career,
    age: nextAge,
    season: nextSeason,
    week: nextWeek,
    actionPoints: 2,
    energy: Math.min(100, career.energy + (isNewSeason ? 100 : 18)),
    seasonWins: isNewSeason ? 0 : career.seasonWins,
    seasonRides: isNewSeason ? 0 : career.seasonRides,
    stats: nextStats,
    pendingMilestones,
    hasCompletedRaceThisWeek: false,
    seasonSummaryReady: false,
    weeklyLog: logs.slice(0, 12),
  };

  const offers = generateWeeklyOffers(baseNext, fixture);
  baseNext.weeklyOffers = offers;
  baseNext.trackworkBonusTrainerId = null;

  if (offers.length === 0) {
    baseNext.weeklyLog = [
      `第 ${nextWeek} 賽日（${fixture.meetingName}）暫未獲派實戰坐騎，建議趁空檔晨操試閘或拜訪練馬師。`,
      ...baseNext.weeklyLog,
    ].slice(0, 12);
  }

  saveCareer(baseNext);
  return baseNext;
}

/**
 * 快速推進至下一個擁有實戰坐騎的賽馬日（最多快轉 6 週，避免無限迴圈，並自動恢復體能）
 */
export function fastForwardToNextRide(career: CareerState): CareerState {
  let curr = career;
  for (let i = 0; i < 6; i++) {
    curr = advanceToNextWeek(curr);
    if (curr.seasonSummaryReady || curr.weeklyOffers.length > 0) {
      break;
    }
  }
  return curr;
}

export function dismissMilestone(career: CareerState, milestoneId: string): CareerState {
  const next: CareerState = {
    ...career,
    pendingMilestones: career.pendingMilestones.filter((m) => m.id !== milestoneId),
  };
  saveCareer(next);
  return next;
}

export function retireCareer(career: CareerState): CareerState {
  const next: CareerState = {
    ...career,
    retired: true,
    retiredSeason: career.season,
    retiredAge: career.age,
    pendingMilestones: [],
    weeklyLog: [
      `於第 ${career.season} 季（${career.age} 歲）正式宣布光榮掛靴退休，生涯累積 ${career.totalWins} 場頭馬與 ${career.trophies.length} 座大賽錦標！`,
      ...career.weeklyLog,
    ].slice(0, 12),
  };
  saveCareer(next);
  return next;
}
