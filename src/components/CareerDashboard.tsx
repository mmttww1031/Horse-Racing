import React, { useRef, useState } from 'react';
import {
  Award,
  Calendar,
  ChevronRight,
  Download,
  Dumbbell,
  FastForward,
  Flag,
  Globe,
  Handshake,
  Heart,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Trophy,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  CareerState,
  JockeyStats,
  RacecourseId,
  RideOffer,
  getApprenticeClaim,
  getDifficultyLabel,
  getGoingLabel,
  getJockeyTitle,
  getRaceClassLabel,
  getRunningStyleLabel,
  getTacticLabel,
  getWeatherLabel,
} from '../types/game';
import { HK_SEASON_CALENDAR } from '../data/calendar';
import { RACECOURSES, RACECOURSE_LIST } from '../data/racecourses';
import { getClassPromotionRules, getUnlockedClasses } from '../data/trainersAndHorses';
import { OffWeekActionType, exportCareerJson } from '../state/careerStore';
import { SilkIcon } from './SilkIcon';
import { CourseDiagramSvg } from './CourseDiagramSvg';
import heroHappyValleyImg from '../assets/images/hero_happy_valley_night_1797325150461.jpg';

type DashboardTab = 'week' | 'stables' | 'training' | 'calendar' | 'honors';

interface CareerDashboardProps {
  career: CareerState;
  actionFeedback: string | null;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onSelectOffer: (offer: RideOffer) => void;
  onStartTrialCourse: (courseId: RacecourseId) => void;
  onOffWeekAction: (
    action: OffWeekActionType,
    options?: { trainerId?: string; statFocus?: keyof JockeyStats }
  ) => void;
  onAdvanceWeek: () => void;
  onFastForward: () => void;
  onDismissMilestone: (id: string) => void;
  onRetireCareer: () => void;
  onImportCareer: (json: string) => boolean;
  onResetCareer: () => void;
}

const STAT_META: { key: keyof JockeyStats; label: string; desc: string }[] = [
  { key: 'gate', label: '出閘反應', desc: '擴大開閘黃金區域，提升搶佔內欄先機能力' },
  { key: 'pace', label: '步速判斷', desc: '減少早中段體力無謂損耗，穩定配速留力' },
  { key: 'whip', label: '催策推騎', desc: '強化直路推騎加速與節奏打鞭的爆發威力' },
  { key: 'balance', label: '平衡走位', desc: '提高高速變線靈活度與馬匹極速發揮效率' },
  { key: 'positioning', label: '走位意識', desc: '減少過彎蝕位並更容易脫離馬群受困局面' },
  { key: 'affinity', label: '馬匹親和', desc: '讓陌生坐騎更快配合指令並提升上限發揮' },
];

const HAPPY_VALLEY_IMG = heroHappyValleyImg;

export const CareerDashboard: React.FC<CareerDashboardProps> = ({
  career,
  actionFeedback,
  isFullscreen = false,
  onToggleFullscreen,
  onSelectOffer,
  onStartTrialCourse,
  onOffWeekAction,
  onAdvanceWeek,
  onFastForward,
  onDismissMilestone,
  onRetireCareer,
  onImportCareer,
  onResetCareer,
}) => {
  const [tab, setTab] = useState<DashboardTab>('week');
  const [selectedTrainerId, setSelectedTrainerId] = useState<string>(career.mentorTrainerId);
  const [selectedStat, setSelectedStat] = useState<keyof JockeyStats>('pace');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRetireOpen, setConfirmRetireOpen] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [hvImgError, setHvImgError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fixture = HK_SEASON_CALENDAR[career.week - 1] || HK_SEASON_CALENDAR[0];
  const claim = getApprenticeClaim(career.totalWins);
  const title = getJockeyTitle(career.totalWins, career.reputation, career.trophies.length);
  const winRate =
    career.totalRides > 0 ? ((career.totalWins / career.totalRides) * 100).toFixed(1) : '0.0';

  const nextClaimMilestone =
    career.totalWins < 20
      ? { target: 20, nextLabel: '減 7 磅' }
      : career.totalWins < 45
      ? { target: 45, nextLabel: '減 5 磅' }
      : career.totalWins < 70
      ? { target: 70, nextLabel: '減 3 磅' }
      : career.totalWins < 95
      ? { target: 95, nextLabel: '正式畢業' }
      : null;

  const hkTrainers = career.trainers.filter((t) => t.region === 'HK');
  const overseasTrainers = career.trainers.filter((t) => t.region !== 'HK');
  const difficulty = career.difficulty || 'normal';
  const promotionRules = getClassPromotionRules(difficulty);
  const bestTrustTrainer = [...hkTrainers].sort((a, b) => b.trust - a.trust)[0];
  const maxHkTrust = bestTrustTrainer?.trust ?? 0;
  const unlockedClasses = getUnlockedClasses(career.reputation, career.totalWins, maxHkTrust, difficulty);
  const highestUnlockedClass = unlockedClasses[unlockedClasses.length - 1] || 'C5';
  const nextPromotionRule = promotionRules.find((r) => !unlockedClasses.includes(r.cls)) || null;

  const hasAvailableOffers = career.weeklyOffers.length > 0 && career.actionPoints > 0;

  const handleExportSave = () => {
    const json = exportCareerJson(career);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hk_jockey_${career.jockeyName}_S${career.season}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportCareer(String(reader.result || ''));
      setImportStatus(ok ? '已成功載入存檔並恢復生涯進度！' : '存檔格式不符，請確認選擇正確的 JSON 存檔檔。');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Primary CTA handler in Top Bar Zone 3
  const handlePrimaryTopCta = () => {
    if (career.seasonSummaryReady) {
      onAdvanceWeek();
      return;
    }
    if (hasAvailableOffers) {
      if (tab !== 'week') {
        setTab('week');
      } else {
        onSelectOffer(career.weeklyOffers[0]);
      }
      return;
    }
    onAdvanceWeek();
  };

  // ==================== RETIRED CAREER SUMMARY VIEW ====================
  if (career.retired) {
    const bestTrainer = [...career.trainers].sort((a, b) => b.winsTogether - a.winsTogether || b.trust - a.trust)[0];
    const g1Wins = career.trophies.filter((t) => t.raceClass === 'G1').length;
    const hallGrade =
      career.peakReputation >= 820 && g1Wins >= 2
        ? { code: 'S', label: '世紀殿堂傳奇騎師' }
        : career.totalWins >= 95 || career.peakReputation >= 600
        ? { code: 'A', label: '香港馬壇冠軍大師傅' }
        : career.totalWins >= 45
        ? { code: 'B', label: '沙田實績名將騎師' }
        : { code: 'C', label: '香江見習／職業騎師' };
    const topClassReached = unlockedClasses[unlockedClasses.length - 1] || 'C5';

    return (
      <div className="min-h-screen w-full bg-[#081C15] text-[#F5F2EA] py-10 px-4 sm:px-6 overflow-y-auto">
        <div className="max-w-5xl mx-auto space-y-6">
          {onToggleFullscreen && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0F2D23] hover:bg-[#194A3B] border border-[#C9A24B]/40 text-xs font-medium text-[#DFBE72] rounded transition-colors"
                title={isFullscreen ? '退出全螢幕 (F)' : '全螢幕顯示 (F)'}
                aria-label="切換全螢幕"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span>{isFullscreen ? '退出全螢幕' : '全螢幕'}</span>
              </button>
            </div>
          )}
          <div className="bg-[#0F2D23] border-2 border-[#DFBE72] rounded-xl p-7 sm:p-10 space-y-6 shadow-2xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-[#C9A24B]/25">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-bold tracking-widest text-[#DFBE72] uppercase">
                  <Flag className="w-4 h-4" /> 光榮掛靴 · 傳奇生涯總結
                </div>
                <h1 className="font-serif-hk text-3xl sm:text-4xl font-bold text-[#F5F2EA]">
                  {career.jockeyName} 騎師生涯榮譽檔案
                </h1>
                <p className="text-sm text-[#D4DFD8]">
                  於第 {career.retiredSeason ?? career.season} 馬季（{career.retiredAge ?? career.age} 歲）光榮退役 ·{' '}
                  {title} · {getDifficultyLabel(difficulty)}難度 · 最高達成班次 {getRaceClassLabel(topClassReached)}
                </p>
              </div>
              <div className="flex items-center gap-4 px-5 py-3.5 bg-[#081C15] border border-[#DFBE72]/50 rounded-lg shrink-0">
                <div className="text-xs text-[#B8C7BE]">馬會殿堂評級</div>
                <div className="font-mono-num text-4xl font-black text-[#DFBE72]">{hallGrade.code}</div>
                <div className="text-xs font-semibold text-[#F5F2EA] max-w-[110px] leading-snug">
                  {hallGrade.label}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              <div className="bg-[#081C15]/70 border border-white/8 rounded-lg p-4">
                <div className="text-[11px] text-[#B8C7BE]">總出賽 / 頭馬</div>
                <div className="font-mono-num text-xl font-bold text-[#DFBE72] mt-1">
                  {career.totalWins} <span className="text-xs text-[#B8C7BE]">/ {career.totalRides}</span>
                </div>
              </div>
              <div className="bg-[#081C15]/70 border border-white/8 rounded-lg p-4">
                <div className="text-[11px] text-[#B8C7BE]">生涯勝率</div>
                <div className="font-mono-num text-xl font-bold text-[#F5F2EA] mt-1">{winRate}%</div>
              </div>
              <div className="bg-[#081C15]/70 border border-white/8 rounded-lg p-4">
                <div className="text-[11px] text-[#B8C7BE]">亞軍 / 季軍</div>
                <div className="font-mono-num text-xl font-bold text-[#F5F2EA] mt-1">
                  {career.totalSeconds} / {career.totalThirds}
                </div>
              </div>
              <div className="bg-[#081C15]/70 border border-white/8 rounded-lg p-4">
                <div className="text-[11px] text-[#B8C7BE]">大賽獎盃數</div>
                <div className="font-mono-num text-xl font-bold text-[#DFBE72] mt-1">
                  {career.trophies.length} 座
                </div>
              </div>
              <div className="bg-[#081C15]/70 border border-white/8 rounded-lg p-4">
                <div className="text-[11px] text-[#B8C7BE]">巔峰知名度</div>
                <div className="font-mono-num text-xl font-bold text-[#F5F2EA] mt-1">
                  {career.peakReputation}
                </div>
              </div>
              <div className="bg-[#081C15]/70 border border-white/8 rounded-lg p-4">
                <div className="text-[11px] text-[#B8C7BE]">累積獎金分成</div>
                <div className="font-mono-num text-base font-bold text-[#DFBE72] mt-1">
                  HK$ {career.totalEarningsHKD.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div className="bg-[#081C15]/60 border border-[#C9A24B]/20 rounded-lg p-5 space-y-3">
                <h2 className="font-serif-hk text-base font-bold text-[#DFBE72]">封存六維騎術能力</h2>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
                  {STAT_META.map((s) => (
                    <div key={s.key} className="flex items-center justify-between border-b border-white/5 pb-1">
                      <span className="text-[#D4DFD8]">{s.label}</span>
                      <span className="font-mono-num font-bold text-[#DFBE72]">{career.stats[s.key]}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#081C15]/60 border border-[#C9A24B]/20 rounded-lg p-5 space-y-3">
                <h2 className="font-serif-hk text-base font-bold text-[#DFBE72]">生涯重要合作與評價</h2>
                <div className="text-xs text-[#D4DFD8] space-y-2 leading-relaxed">
                  <div>
                    <span className="text-[#B8C7BE]">最佳合作馬房：</span>
                    <span className="font-semibold text-[#F5F2EA]">{bestTrainer?.name}</span>（攜手{' '}
                    <span className="font-mono-num text-[#DFBE72]">{bestTrainer?.winsTogether}</span> 勝 /{' '}
                    <span className="font-mono-num">{bestTrainer?.ridesTogether}</span> 戰）
                  </div>
                  <div>
                    <span className="text-[#B8C7BE]">見習資格結算：</span>
                    <span className="font-semibold text-[#F5F2EA]">
                      {claim === 0 ? '已完成 95 勝畢業升格大師傅' : `見習生（退役時享 -${claim} 磅減磅）`}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#B8C7BE]">一級賽冠軍數：</span>
                    <span className="font-mono-num font-semibold text-[#DFBE72]">{g1Wins} 場 G1 桂冠</span>
                  </div>
                </div>
              </div>
            </div>

            {career.trophies.length > 0 && (
              <div className="space-y-3 pt-2">
                <h2 className="font-serif-hk text-lg font-bold text-[#F5F2EA] flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[#DFBE72]" />
                  <span>珍藏錦標獎盃陳列室</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {career.trophies.map((tr) => (
                    <div key={tr.id} className="bg-[#081C15]/80 border border-[#DFBE72]/35 rounded-lg p-4 space-y-1">
                      <div className="text-[11px] text-[#DFBE72]">
                        {getRaceClassLabel(tr.raceClass)} · {tr.dateLabel}
                      </div>
                      <div className="font-serif-hk text-sm font-bold text-[#F5F2EA]">{tr.raceName}</div>
                      <div className="text-xs text-[#B8C7BE]">
                        策騎「{tr.horseName}」· {RACECOURSES[tr.courseId].name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-[#C9A24B]/25">
              <button
                onClick={handleExportSave}
                className="flex items-center gap-2 px-4 py-2.5 bg-[#143B2E] hover:bg-[#1E5442] border border-[#C9A24B]/40 text-[#DFBE72] text-xs font-semibold rounded-md transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>匯出退休紀念存檔 (.json)</span>
              </button>

              {!confirmReset ? (
                <button
                  onClick={() => setConfirmReset(true)}
                  className="flex items-center gap-2 px-6 py-3 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-sm rounded-md transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>開啟全新見習騎師生涯</span>
                </button>
              ) : (
                <div className="flex items-center gap-2.5">
                  <span className="text-xs text-[#DFBE72]">確定開始全新騎師生涯？</span>
                  <button
                    onClick={() => {
                      setConfirmReset(false);
                      onResetCareer();
                    }}
                    className="px-4 py-2 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] text-xs font-bold rounded-md"
                  >
                    確定開啟新局
                  </button>
                  <button
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-2 text-xs text-[#B8C7BE] hover:text-[#F5F2EA]"
                  >
                    保留檔案
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#081C15] text-[#F5F2EA] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract (gap-8, 1-line brand, 5 concise nav links, 1 primary action) */}
      <header className="sticky top-0 z-30 bg-[#081C15]/96 border-b border-[#C9A24B]/25 px-6 lg:px-10 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            onClick={() => setTab('week')}
            className="font-serif-hk text-xl font-bold tracking-wide text-[#DFBE72] whitespace-nowrap shrink-0"
          >
            香江策騎錄
          </button>

          {/* Zone 2: 5 Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                ['week', '本週賽程'],
                ['stables', '馬房人脈'],
                ['training', '能力養成'],
                ['calendar', '賽季賽曆'],
                ['honors', '生涯榮譽'],
              ] as [DashboardTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  tab === key
                    ? 'border-[#C9A24B] text-[#F5F2EA]'
                    : 'border-transparent text-[#B8C7BE] hover:text-[#F5F2EA]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Action & Persistent Fullscreen Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="flex items-center gap-1.5 px-2.5 py-2 bg-[#12372C] hover:bg-[#194A3B] border border-[#C9A24B]/35 text-[#DFBE72] text-xs font-medium rounded transition-colors whitespace-nowrap"
                title={isFullscreen ? '退出全螢幕 (F)' : '全螢幕顯示 (F)'}
                aria-label="切換全螢幕"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                <span className="hidden sm:inline">{isFullscreen ? '退出全螢幕' : '全螢幕'}</span>
              </button>
            )}
            <button
              onClick={handlePrimaryTopCta}
              className="flex items-center gap-1.5 px-4 py-2 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-xs sm:text-sm rounded transition-colors whitespace-nowrap shrink-0"
            >
              <span>
                {career.seasonSummaryReady
                  ? `展開第 ${career.season + 1} 馬季`
                  : hasAvailableOffers
                  ? '檢視坐騎出賽'
                  : '進入下一賽日'}
              </span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Tab Strip */}
        <div className="flex md:hidden items-center gap-5 overflow-x-auto pt-3 mt-3 border-t border-[#C9A24B]/15 text-xs">
          {(
            [
              ['week', '本週賽程'],
              ['stables', '馬房人脈'],
              ['training', '能力養成'],
              ['calendar', '賽季賽曆'],
              ['honors', '生涯榮譽'],
            ] as [DashboardTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`pb-1 border-b-2 whitespace-nowrap shrink-0 ${
                tab === key ? 'border-[#C9A24B] text-[#F5F2EA] font-semibold' : 'border-transparent text-[#B8C7BE]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Container (Desktop 1280px max-w-7xl) */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 lg:px-10 py-8 space-y-8">
        {/* Jockey Identity & Season Context Strip (Clean unboxed metadata with · separators) */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#C9A24B]/20">
          <div>
            <div className="text-xs text-[#DFBE72] tracking-wide">
              第 {career.season} 馬季 · 第 {career.week} / 32 賽日 · {fixture.dateLabel} ·{' '}
              {fixture.meetingName} · {getDifficultyLabel(difficulty)}難度
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-1.5">
              <h1 className="font-serif-hk text-3xl font-bold text-[#F5F2EA]">
                {career.jockeyName}
                <span className="text-base font-normal text-[#DFBE72] ml-2.5 font-mono-num">
                  {career.age} 歲
                </span>
                <span className="text-base font-normal text-[#B8C7BE] ml-2.5">{title}</span>
              </h1>
              <button
                onClick={() => setConfirmRetireOpen(true)}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#DFBE72] hover:text-[#081C15] bg-[#12372C] hover:bg-[#DFBE72] border border-[#C9A24B]/40 rounded transition-colors"
                title="光榮掛靴退休並結算生涯紀錄"
              >
                <Flag className="w-3 h-3" />
                <span>退休</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-x-8 gap-y-3 text-left lg:text-right">
            <div>
              <div className="text-[11px] text-[#B8C7BE]">頭馬 / 出賽</div>
              <div className="font-mono-num text-lg font-bold text-[#DFBE72]">
                {career.totalWins} <span className="text-xs font-normal text-[#B8C7BE]">/ {career.totalRides}</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#B8C7BE]">見習減磅</div>
              <div className="font-mono-num text-lg font-bold text-[#F5F2EA]">
                {claim > 0 ? `-${claim} 磅` : '無減磅'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#B8C7BE]">馬壇知名度</div>
              <div className="font-mono-num text-lg font-bold text-[#F5F2EA]">{career.reputation}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#B8C7BE]">體能狀態</div>
              <div className="font-mono-num text-lg font-bold text-[#F5F2EA]">{career.energy}%</div>
            </div>
            <div>
              <div className="text-[11px] text-[#B8C7BE]">本週行動點</div>
              <div className="font-mono-num text-lg font-bold text-[#72D6A3]">{career.actionPoints} / 2</div>
            </div>
          </div>
        </section>

        {/* Action Feedback Banner */}
        {actionFeedback && (
          <div className="bg-[#143B2E] border border-[#C9A24B]/45 rounded-md px-5 py-3 text-sm text-[#F5F2EA]">
            {actionFeedback}
          </div>
        )}

        {/* Season End Summary Ceremony Banner (After Week 32) */}
        {career.seasonSummaryReady && (
          <section className="bg-[#0F2D23] border border-[#DFBE72] rounded-lg p-7 space-y-4">
            <div className="text-xs text-[#DFBE72] tracking-wider">馬季煞科年度總結</div>
            <h2 className="font-serif-hk text-2xl font-bold text-[#F5F2EA]">
              第 {career.season} 香港馬季圓滿結束！
            </h2>
            <p className="text-sm text-[#D4DFD8] leading-relaxed max-w-3xl">
              本馬季您共策騎出賽 <span className="font-mono-num font-bold text-[#DFBE72]">{career.seasonRides}</span>{' '}
              次，摘下 <span className="font-mono-num font-bold text-[#DFBE72]">{career.seasonWins}</span>{' '}
              場頭馬；生涯累積總獎金分成達{' '}
              <span className="font-mono-num font-bold text-[#F5F2EA]">
                HK$ {career.totalEarningsHKD.toLocaleString()}
              </span>
              。經過暑期歇暑休養，體能將全面回復至 100%，迎接新一季香港打吡與海外一級賽的挑戰！
            </p>
            <button
              onClick={onAdvanceWeek}
              className="px-6 py-3 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-sm rounded transition-colors"
            >
              踏入第 {career.season + 1} 馬季開鑼日
            </button>
          </section>
        )}

        {/* ==================== TAB 1: THIS WEEK (本週賽程) ==================== */}
        {tab === 'week' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left 8 Columns: Weekly Ride Offers or Authentic No-Ride Apprentice Notice */}
            <div className="lg:col-span-8 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif-hk text-xl font-bold text-[#F5F2EA]">本週策騎聘約</h2>
                  <p className="text-xs text-[#B8C7BE] mt-1">
                    場地：{RACECOURSES[fixture.primaryCourse].name}
                    {fixture.secondaryCourse ? ` / ${RACECOURSES[fixture.secondaryCourse].name}` : ''}
                    {fixture.featureRaceName ? ` · 焦點大賽：${fixture.featureRaceName}` : ''}
                  </p>
                </div>
                {career.weeklyOffers.length === 0 && !career.seasonSummaryReady && (
                  <button
                    onClick={onFastForward}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#143B2E] hover:bg-[#1C4D3D] border border-[#C9A24B]/35 text-[#DFBE72] rounded transition-colors whitespace-nowrap"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>快轉至有坐騎賽日</span>
                  </button>
                )}
              </div>

              {career.weeklyOffers.length === 0 && career.hasCompletedRaceThisWeek ? (
                <div className="bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg p-7 space-y-4">
                  <div className="text-base font-serif-hk font-bold text-[#DFBE72]">
                    本賽日坐騎已全數完賽
                  </div>
                  <p className="text-sm text-[#B8C7BE] leading-relaxed">
                    您已完成本週所有策騎聘約。您仍可使用剩餘行動點數（{career.actionPoints} 點）進行恢復、晨操或馬房交流，或直接推進至下一個賽馬日。
                  </p>
                  <button
                    onClick={onAdvanceWeek}
                    className="px-5 py-2.5 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-sm rounded transition-colors"
                  >
                    推進至第 {career.week < 32 ? career.week + 1 : 32} 賽日
                  </button>
                </div>
              ) : career.weeklyOffers.length === 0 ? (
                <div className="bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg p-8 space-y-4">
                  <div className="text-xs text-[#DFBE72]">見習期空檔星期</div>
                  <h3 className="font-serif-hk text-2xl font-bold text-[#F5F2EA]">
                    本週暫未獲練馬師派發實戰坐騎
                  </h3>
                  <p className="text-sm text-[#B8C7BE] leading-relaxed max-w-2xl">
                    見習騎師起步階段尚未建立穩固口碑，並非每個賽日都有坐騎。請把握右側「空檔備戰行動」進行
                    <span className="text-[#F5F2EA] font-medium">晨操試閘</span>（大幅提高下週獲派坐騎機率）、
                    <span className="text-[#F5F2EA] font-medium">體能專項訓練</span>或
                    <span className="text-[#F5F2EA] font-medium">拜訪練馬師</span>
                    ，完成後即可推進或快轉至下一個出賽日。
                  </p>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      onClick={onAdvanceWeek}
                      className="px-5 py-2.5 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-sm rounded transition-colors"
                    >
                      結束本週 · 前往下一賽日
                    </button>
                    <button
                      onClick={onFastForward}
                      className="flex items-center gap-1.5 px-5 py-2.5 bg-[#143B2E] hover:bg-[#1C4D3D] border border-[#C9A24B]/30 text-[#F5F2EA] text-sm font-medium rounded transition-colors"
                    >
                      <FastForward className="w-4 h-4 text-[#C9A24B]" />
                      <span>自動快轉至有坐騎的星期</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {career.actionPoints <= 0 && (
                    <div className="bg-[#0F2D23] border border-[#DFBE72]/55 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-bold text-[#DFBE72]">本週行動點已用盡（0 / 2）</div>
                        <p className="text-xs text-[#B8C7BE] mt-1">
                          每場正式出賽皆需消耗 1 點行動點；請先推進至下一個賽馬日以回復行動點。
                        </p>
                      </div>
                      <button
                        onClick={onAdvanceWeek}
                        className="px-4 py-2 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-xs rounded transition-colors whitespace-nowrap shrink-0"
                      >
                        推進至第 {career.week < 32 ? career.week + 1 : 32} 賽日
                      </button>
                    </div>
                  )}
                  {career.weeklyOffers.map((offer) => {
                    const course = RACECOURSES[offer.courseId];
                    const effectiveClaim = offer.raceClass === 'G1' ? 0 : claim;
                    const carried = Math.max(105, offer.baseWeightLbs - effectiveClaim);
                    return (
                      <div
                        key={offer.id}
                        className={`bg-[#0F2D23] rounded-lg p-6 border transition-colors ${
                          offer.isInternationalInvite
                            ? 'border-[#DFBE72]'
                            : offer.isMajorFeature
                            ? 'border-[#C9A24B]/65'
                            : 'border-[#C9A24B]/25 hover:border-[#C9A24B]/55'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#C9A24B]/18">
                          <div className="flex items-start gap-3.5">
                            <SilkIcon
                              primary={offer.horse.silkPrimary}
                              secondary={offer.horse.silkSecondary}
                              pattern={offer.horse.silkPattern}
                              size={42}
                              className="shrink-0 mt-0.5"
                            />
                            <div>
                              <div className="text-xs text-[#DFBE72]">
                                {offer.isInternationalInvite ? '海外一級賽遠征邀請 · ' : ''}
                                {getRaceClassLabel(offer.raceClass)} · {course.name} ·{' '}
                                <span className="font-mono-num">{offer.distance}m</span>
                              </div>
                              <h3 className="font-serif-hk text-xl font-bold text-[#F5F2EA] mt-0.5">
                                {offer.raceName}
                                <span className="text-base font-normal text-[#DFBE72] ml-2.5">
                                  坐騎：{offer.horse.name}
                                </span>
                              </h3>
                              <div className="text-xs text-[#B8C7BE] mt-1">
                                {offer.trainer.name} · 馬主：{offer.horse.ownerName} · 場地：
                                {getGoingLabel(offer.going)}（{getWeatherLabel(offer.weather)}）
                              </div>
                            </div>
                          </div>

                          <div className="text-left sm:text-right shrink-0">
                            <div className="text-[11px] text-[#B8C7BE]">總獎金</div>
                            <div className="font-mono-num text-sm font-bold text-[#DFBE72]">
                              HK$ {offer.purseHKD.toLocaleString()}
                            </div>
                            <div className="text-xs text-[#B8C7BE] font-mono-num mt-0.5">
                              獨贏賠率 {offer.winOdds.toFixed(1)}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 py-4 text-xs">
                          <div>
                            <div className="text-[#B8C7BE]">馬匹評分</div>
                            <div className="font-mono-num text-base font-bold text-[#F5F2EA] mt-0.5">
                              {offer.horse.rating}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#B8C7BE]">檔位 / 負磅</div>
                            <div className="font-mono-num text-base font-bold text-[#F5F2EA] mt-0.5">
                              {offer.draw} 檔 · {carried} 磅
                            </div>
                          </div>
                          <div>
                            <div className="text-[#B8C7BE]">速度 / 爆發</div>
                            <div className="font-mono-num text-base font-bold text-[#F5F2EA] mt-0.5">
                              {offer.horse.speed} / {offer.horse.kick}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#B8C7BE]">氣量 / 場地適應</div>
                            <div className="font-mono-num text-base font-bold text-[#F5F2EA] mt-0.5">
                              {offer.horse.stamina} / {offer.horse.goingAptitude}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#B8C7BE]">跑法特性</div>
                            <div className="text-sm font-semibold text-[#DFBE72] mt-0.5">
                              {getRunningStyleLabel(offer.horse.runningStyle)}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-white/8">
                          <div className="text-xs text-[#C7D4CC]">
                            <span className="text-[#DFBE72] font-medium">練馬師指示：</span>
                            {getTacticLabel(offer.tacticInstruction)}（目標前 {offer.expectedFinish} 名）
                          </div>
                          <button
                            disabled={career.actionPoints <= 0}
                            onClick={() => onSelectOffer(offer)}
                            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-[#C9A24B] hover:bg-[#DFBE72] disabled:opacity-45 disabled:cursor-not-allowed text-[#081C15] font-bold text-xs sm:text-sm rounded transition-colors whitespace-nowrap shrink-0"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>
                              {career.actionPoints > 0 ? '檢視排位表並出賽 (-1 AP)' : '行動點不足 (-1 AP)'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Weekly Racing News & Log */}
              <div className="pt-4 space-y-3">
                <h3 className="font-serif-hk text-base font-bold text-[#DFBE72]">馬壇動態紀錄</h3>
                <ul className="divide-y divide-[#C9A24B]/15 border-t border-[#C9A24B]/15">
                  {career.weeklyLog.slice(0, 6).map((line, idx) => (
                    <li key={idx} className="py-2.5 text-xs sm:text-sm text-[#C7D4CC] leading-relaxed">
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right 4 Columns: Class Promotion Roadmap + Off-Week Actions Panel */}
            <div className="lg:col-span-4 space-y-5">
              {/* Clear Next Class Promotion Progress Card */}
              <section className="bg-[#0F2D23] border border-[#C9A24B]/35 rounded-lg p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#C9A24B]/20">
                  <div>
                    <div className="text-[11px] text-[#B8C7BE]">
                      目前最高出賽資格：<span className="text-[#72D6A3] font-semibold">{getRaceClassLabel(highestUnlockedClass)}</span>
                    </div>
                    <h2 className="font-serif-hk text-base font-bold text-[#DFBE72] mt-0.5">
                      {nextPromotionRule
                        ? `升班目標：${getRaceClassLabel(nextPromotionRule.cls)}`
                        : '已達香港賽馬最高殿堂 (G1)'}
                    </h2>
                  </div>
                  <span className="font-mono-num text-xs text-[#DFBE72] shrink-0">
                    {unlockedClasses.length} / {promotionRules.length}
                  </span>
                </div>

                {nextPromotionRule ? (
                  <div className="space-y-3 text-xs">
                    {[
                      {
                        label: '馬壇知名度',
                        curr: career.reputation,
                        req: nextPromotionRule.minReputation,
                        unit: '',
                      },
                      {
                        label: '生涯頭馬',
                        curr: career.totalWins,
                        req: nextPromotionRule.minWins,
                        unit: ' 勝',
                      },
                      {
                        label: `最高馬房信任（${bestTrustTrainer?.name || '練馬師'}）`,
                        curr: maxHkTrust,
                        req: nextPromotionRule.minTrust,
                        unit: '',
                      },
                    ].map((m) => {
                      const met = m.curr >= m.req;
                      const remain = Math.max(0, m.req - m.curr);
                      const pct = Math.min(100, Math.round((m.curr / Math.max(1, m.req)) * 100));
                      return (
                        <div key={m.label} className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#D4DFD8] truncate">{m.label}</span>
                            <span
                              className={`font-mono-num shrink-0 font-semibold ${
                                met ? 'text-[#72D6A3]' : 'text-[#DFBE72]'
                              }`}
                            >
                              {m.curr}/{m.req}
                              {m.unit}{' '}
                              {met ? '· 已達標' : `（尚差 ${remain}${m.unit}）`}
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-[#081C15] rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                met ? 'bg-[#2E8B57]' : 'bg-[#C9A24B]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                    <p className="text-[11px] text-[#B8C7BE] leading-relaxed pt-1">
                      須同時滿足以上三項條件方可解鎖；進軍第一班至一級賽亦須與高班大馬房（如蔡永明、蘇啟明、羅德華、方耀榮）累積足夠信任。
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#C7D4CC] leading-relaxed">
                    您已完全解鎖由第五班至國際一級賽 G1 的全部出賽資格，繼續累積頭馬並與頂級大馬房攜手挑戰香港打吡與海外一級賽！
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setTab('training')}
                  className="w-full py-1.5 text-[11px] font-medium text-[#DFBE72] hover:text-[#F5F2EA] bg-[#081C15]/70 hover:bg-[#143B2E] border border-[#C9A24B]/25 rounded transition-colors"
                >
                  查看完整 8 階升班階梯與能力養成 →
                </button>
              </section>

              <aside className="bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg p-6 space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-[#C9A24B]/20">
                  <h2 className="font-serif-hk text-lg font-bold text-[#F5F2EA]">每週備戰與晨操</h2>
                  <span className="font-mono-num text-xs text-[#DFBE72]">
                    剩餘 {career.actionPoints} / 2 行動點
                  </span>
                </div>

              {/* Trainer selector for Trackwork / Visit */}
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8C7BE]" htmlFor="action-trainer">
                  指定合作馬房
                </label>
                <select
                  id="action-trainer"
                  value={selectedTrainerId}
                  onChange={(e) => setSelectedTrainerId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#081C15] border border-[#C9A24B]/30 rounded text-xs text-[#F5F2EA] focus:outline-none focus:border-[#DFBE72]"
                >
                  {hkTrainers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}（信任度 {t.trust} · {t.minClass}–{t.maxClass}）
                    </option>
                  ))}
                </select>
              </div>

              {/* Stat selector for Fitness Drill */}
              <div className="space-y-1.5">
                <label className="text-xs text-[#B8C7BE]" htmlFor="action-stat">
                  專項騎術訓練重點
                </label>
                <select
                  id="action-stat"
                  value={selectedStat}
                  onChange={(e) => setSelectedStat(e.target.value as keyof JockeyStats)}
                  className="w-full px-3 py-2 bg-[#081C15] border border-[#C9A24B]/30 rounded text-xs text-[#F5F2EA] focus:outline-none focus:border-[#DFBE72]"
                >
                  {STAT_META.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}（目前 {career.stats[s.key]}）
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  disabled={career.actionPoints <= 0}
                  onClick={() => onOffWeekAction('trackwork', { trainerId: selectedTrainerId })}
                  className="w-full text-left p-3.5 rounded border border-[#C9A24B]/30 bg-[#081C15]/70 hover:bg-[#143B2E] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <div className="flex items-center justify-between text-sm font-semibold text-[#F5F2EA]">
                    <span className="flex items-center gap-2">
                      <Sun className="w-4 h-4 text-[#DFBE72]" /> 沙田清晨晨操試閘
                    </span>
                    <span className="font-mono-num text-[11px] text-[#B8C7BE]">體能 -18%</span>
                  </div>
                  <p className="text-xs text-[#B8C7BE] mt-1">
                    協助指定馬房試跑，提升練馬師信任與親和力，顯著增加下週獲派坐騎機率。
                  </p>
                </button>

                <button
                  disabled={career.actionPoints <= 0}
                  onClick={() => onOffWeekAction('fitness_drill', { statFocus: selectedStat })}
                  className="w-full text-left p-3.5 rounded border border-[#C9A24B]/30 bg-[#081C15]/70 hover:bg-[#143B2E] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <div className="flex items-center justify-between text-sm font-semibold text-[#F5F2EA]">
                    <span className="flex items-center gap-2">
                      <Dumbbell className="w-4 h-4 text-[#DFBE72]" /> 體能與模擬木馬訓練
                    </span>
                    <span className="font-mono-num text-[11px] text-[#B8C7BE]">體能 -22%</span>
                  </div>
                  <p className="text-xs text-[#B8C7BE] mt-1">
                    針對所選騎術數值累積專項熟練度（最高 +40 XP，滿 100 突破 +1 點）。
                  </p>
                </button>

                <button
                  disabled={career.actionPoints <= 0}
                  onClick={() => onOffWeekAction('visit_trainer', { trainerId: selectedTrainerId })}
                  className="w-full text-left p-3.5 rounded border border-[#C9A24B]/30 bg-[#081C15]/70 hover:bg-[#143B2E] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <div className="flex items-center justify-between text-sm font-semibold text-[#F5F2EA]">
                    <span className="flex items-center gap-2">
                      <Handshake className="w-4 h-4 text-[#DFBE72]" /> 拜訪練馬師與馬主
                    </span>
                    <span className="font-mono-num text-[11px] text-[#B8C7BE]">體能 -10%</span>
                  </div>
                  <p className="text-xs text-[#B8C7BE] mt-1">
                    深入討論賽事部署與馬匹習性，穩定累積馬房信任度（+5）與馬壇知名度。
                  </p>
                </button>

                <button
                  disabled={career.actionPoints <= 0}
                  onClick={() => onOffWeekAction('rest')}
                  className="w-full text-left p-3.5 rounded border border-white/12 bg-[#081C15]/50 hover:bg-[#143B2E] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <div className="flex items-center justify-between text-sm font-semibold text-[#F5F2EA]">
                    <span className="flex items-center gap-2">
                      <Heart className="w-4 h-4 text-[#72D6A3]" /> 物理治療與狀態恢復
                    </span>
                    <span className="font-mono-num text-[11px] text-[#72D6A3]">體能 +35%</span>
                  </div>
                  <p className="text-xs text-[#B8C7BE] mt-1">
                    維持高體能狀態可確保每次專項訓練與晨操發揮最大成效。
                  </p>
                </button>
              </div>
              </aside>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: STABLES & OWNERS (馬房人脈) ==================== */}
        {tab === 'stables' && (
          <div className="space-y-8">
            <div className="space-y-4">
              <div>
                <h2 className="font-serif-hk text-2xl font-bold text-[#F5F2EA]">香港練馬師與馬主陣營</h2>
                <p className="text-xs text-[#B8C7BE] mt-1">
                  透過實戰完成戰術指令、晨操試閘與拜訪累積信任度，解鎖第一班至香港打吡大賽頂級良駒。
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {hkTrainers.map((t) => (
                  <div
                    key={t.id}
                    className="bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg p-6 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <SilkIcon
                            primary={t.silkPrimary}
                            secondary={t.silkSecondary}
                            pattern={t.silkPattern}
                            size={38}
                            className="shrink-0"
                          />
                          <div>
                            <h3 className="font-serif-hk text-lg font-bold text-[#F5F2EA]">{t.name}</h3>
                            <div className="text-xs text-[#DFBE72]">{t.title}</div>
                          </div>
                        </div>
                        <div className="text-right font-mono-num shrink-0">
                          <div className="text-[11px] text-[#B8C7BE]">信任度</div>
                          <div className="text-xl font-bold text-[#DFBE72]">{t.trust}</div>
                        </div>
                      </div>

                      <div className="h-1.5 w-full bg-[#081C15] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#C9A24B] transition-all duration-300"
                          style={{ width: `${t.trust}%` }}
                        />
                      </div>

                      <p className="text-xs text-[#C7D4CC] leading-relaxed">{t.bio}</p>

                      <div className="text-xs text-[#B8C7BE] space-y-1 pt-1">
                        <div>
                          馬房主力班次：{getRaceClassLabel(t.minClass)} — {getRaceClassLabel(t.maxClass)}
                        </div>
                        <div>
                          擅長賽道：{RACECOURSES[t.preferredCourse].name} · 合作戰績{' '}
                          <span className="font-mono-num text-[#F5F2EA]">
                            {t.winsTogether} 勝 / {t.ridesTogether} 戰
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 pt-3 border-t border-white/8">
                      <button
                        disabled={career.actionPoints <= 0}
                        onClick={() => onOffWeekAction('trackwork', { trainerId: t.id })}
                        className="flex-1 py-2 text-xs font-medium bg-[#143B2E] hover:bg-[#1C4D3D] disabled:opacity-45 text-[#F5F2EA] border border-[#C9A24B]/30 rounded transition-colors whitespace-nowrap"
                      >
                        協助晨操 (-1 AP)
                      </button>
                      <button
                        disabled={career.actionPoints <= 0}
                        onClick={() => onOffWeekAction('visit_trainer', { trainerId: t.id })}
                        className="flex-1 py-2 text-xs font-medium bg-[#081C15] hover:bg-[#143B2E] disabled:opacity-45 text-[#DFBE72] border border-[#C9A24B]/30 rounded transition-colors whitespace-nowrap"
                      >
                        拜訪交流 (-1 AP)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Overseas G1 Inviters */}
            <div className="space-y-4 pt-4 border-t border-[#C9A24B]/20">
              <div>
                <h2 className="font-serif-hk text-2xl font-bold text-[#F5F2EA] flex items-center gap-2">
                  <Globe className="w-5 h-5 text-[#C9A24B]" />
                  <span>海外國際一級賽邀請陣營</span>
                </h2>
                <p className="text-xs text-[#B8C7BE] mt-1">
                  累積足夠馬壇知名度與頭馬後，將於 10 月（凱旋門大賽）、11 月（日本盃）與 6 月（皇家雅士谷）獲發跨國客串帥印。
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {overseasTrainers.map((t) => (
                  <div
                    key={t.id}
                    className="bg-[#0F2D23] border border-[#C9A24B]/30 rounded-lg p-5 space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <SilkIcon
                        primary={t.silkPrimary}
                        secondary={t.silkSecondary}
                        pattern={t.silkPattern}
                        size={34}
                        className="shrink-0"
                      />
                      <div>
                        <h3 className="font-serif-hk text-base font-bold text-[#F5F2EA]">{t.name}</h3>
                        <div className="text-[11px] text-[#DFBE72]">{t.title}</div>
                      </div>
                    </div>
                    <p className="text-xs text-[#C7D4CC] leading-relaxed">{t.bio}</p>
                    <div className="text-xs text-[#B8C7BE] pt-2 border-t border-white/8">
                      目標舞台：{RACECOURSES[t.preferredCourse].name} · 信任度{' '}
                      <span className="font-mono-num text-[#DFBE72]">{t.trust}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: JOCKEY TRAINING & BALANCE (能力養成) ==================== */}
        {tab === 'training' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg p-6 sm:p-7 space-y-6">
                <div className="flex items-center justify-between pb-4 border-b border-[#C9A24B]/20">
                  <div>
                    <h2 className="font-serif-hk text-xl font-bold text-[#F5F2EA]">騎師六維核心數值</h2>
                    <p className="text-xs text-[#B8C7BE] mt-0.5">
                      累積實戰與專項訓練熟練度（100 XP 突破 +1 點），高分段提升漸趨嚴格；{career.age} 歲
                      {career.age >= 32 ? '（已進入老將體能衰退期，季末將微幅自然下降）' : '（32 歲起身體機能會隨年紀自然衰退）'}
                    </p>
                  </div>
                  <span className="font-mono-num text-xs text-[#DFBE72] shrink-0">行動點 {career.actionPoints}/2</span>
                </div>

                <div className="space-y-4">
                  {STAT_META.map((s) => {
                    const val = career.stats[s.key];
                    const xp = career.statProgress?.[s.key] ?? 0;
                    return (
                      <div key={s.key} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <span className="text-sm font-semibold text-[#F5F2EA]">{s.label}</span>
                            <span className="text-xs text-[#B8C7BE] ml-2.5 hidden sm:inline">{s.desc}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono-num text-[11px] text-[#72D6A3]">
                              {val >= 99 ? 'MAX' : `熟練 ${xp}/100`}
                            </span>
                            <span className="font-mono-num text-base font-bold text-[#DFBE72] w-8 text-right">
                              {val}
                            </span>
                            <button
                              disabled={career.actionPoints <= 0 || val >= 99}
                              onClick={() => onOffWeekAction('fitness_drill', { statFocus: s.key })}
                              className="px-2.5 py-1 text-[11px] font-medium bg-[#143B2E] hover:bg-[#1E5442] disabled:opacity-40 text-[#F5F2EA] border border-[#C9A24B]/30 rounded transition-colors whitespace-nowrap"
                            >
                              專項訓練
                            </button>
                          </div>
                        </div>
                        <div className="h-2 w-full bg-[#081C15] rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-[#C9A24B] transition-all duration-300"
                            style={{ width: `${val}%` }}
                          />
                        </div>
                        {val < 99 && (
                          <div className="h-1 w-full bg-[#081C15] rounded-sm overflow-hidden">
                            <div
                              className="h-full bg-[#2E8B57] transition-all duration-300"
                              style={{ width: `${xp}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Career Class Unlock Progression Ladder */}
              <div className="bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-serif-hk text-lg font-bold text-[#F5F2EA]">香港賽馬班次晉升階梯</h3>
                    <p className="text-[11px] text-[#B8C7BE] mt-0.5">
                      每一班次皆須同時滿足「馬壇知名度」、「生涯頭馬」與「練馬師信任度」三項門檻
                    </p>
                  </div>
                  <span className="text-xs font-mono-num text-[#DFBE72] shrink-0">
                    已解鎖 {unlockedClasses.length} / {promotionRules.length} 階
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {promotionRules.map((tier) => {
                    const isUnlocked = unlockedClasses.includes(tier.cls);
                    const isNextTarget = nextPromotionRule?.cls === tier.cls;
                    return (
                      <div
                        key={tier.cls}
                        className={`flex flex-col justify-between gap-1.5 px-3.5 py-2.5 rounded border ${
                          isUnlocked
                            ? 'bg-[#154031] border-[#DFBE72]/55 text-[#F5F2EA]'
                            : isNextTarget
                            ? 'bg-[#102E24] border-[#C9A24B]/65 text-[#F5F2EA]'
                            : 'bg-[#081C15]/60 border-white/8 text-[#B8C7BE]/75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {isUnlocked ? (
                              <Unlock className="w-3.5 h-3.5 text-[#72D6A3] shrink-0" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-[#DFBE72]/80 shrink-0" />
                            )}
                            <span className="font-semibold">{getRaceClassLabel(tier.cls)}</span>
                          </div>
                          <span className="font-mono-num text-[11px] text-[#72D6A3]">
                            {isUnlocked ? '已啟用' : isNextTarget ? '下一階' : '未解鎖'}
                          </span>
                        </div>
                        {!isUnlocked && (
                          <div className="font-mono-num text-[11px] text-[#DFBE72]/90">
                            {isNextTarget
                              ? `知名度 ${career.reputation}/${tier.minReputation} · 頭馬 ${career.totalWins}/${tier.minWins} · 信任 ${maxHkTrust}/${tier.minTrust}`
                              : `知名度 ${tier.minReputation} · ${tier.minWins} 勝 · 信任 ${tier.minTrust}`}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: Apprentice Claim Ladder + Golden Triangle Balance & 6 Racecourse Atlas */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg p-6 space-y-4">
                <h3 className="font-serif-hk text-lg font-bold text-[#F5F2EA]">香港見習騎師減磅階梯</h3>
                <p className="text-xs text-[#C7D4CC] leading-relaxed">
                  真實還原香港賽馬會見習生減磅機制：初期享有 -10 磅優勢協助弱馬在讓磅賽爆冷突圍，隨著頭馬增加逐步減輕減磅直至畢業成為正式騎師。
                </p>

                <div className="space-y-2 text-xs font-mono-num pt-1">
                  {[
                    { range: '0 – 19 勝', claim: '-10 磅', active: career.totalWins < 20 },
                    { range: '20 – 44 勝', claim: '-7 磅', active: career.totalWins >= 20 && career.totalWins < 45 },
                    { range: '45 – 69 勝', claim: '-5 磅', active: career.totalWins >= 45 && career.totalWins < 70 },
                    { range: '70 – 94 勝', claim: '-3 磅', active: career.totalWins >= 70 && career.totalWins < 95 },
                    { range: '95 勝以上', claim: '正式大師傅（0 磅）', active: career.totalWins >= 95 },
                  ].map((tier) => (
                    <div
                      key={tier.range}
                      className={`flex items-center justify-between px-3 py-2 rounded border ${
                        tier.active
                          ? 'bg-[#174636] border-[#DFBE72] text-[#F5F2EA] font-bold'
                          : 'bg-[#081C15]/50 border-white/5 text-[#B8C7BE]'
                      }`}
                    >
                      <span>{tier.range}</span>
                      <span>{tier.claim}</span>
                    </div>
                  ))}
                </div>

                {nextClaimMilestone && (
                  <div className="text-xs text-[#DFBE72] pt-1">
                    距離下一階段（{nextClaimMilestone.nextLabel}）尚差{' '}
                    <span className="font-mono-num font-bold">
                      {nextClaimMilestone.target - career.totalWins}
                    </span>{' '}
                    場頭馬
                  </div>
                )}
              </div>

              <div className="bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg p-6 space-y-3">
                <h3 className="font-serif-hk text-lg font-bold text-[#F5F2EA]">勝負黃金三角平衡</h3>
                <div className="space-y-2 text-xs text-[#C7D4CC] leading-relaxed">
                  <div>
                    <span className="text-[#DFBE72] font-semibold">馬匹實力（約 50%）：</span>
                    決定極速與基本耐力盤；低評分弱馬難以跨級挑戰馬王，必須建立信任爭取頂級良駒。
                  </div>
                  <div>
                    <span className="text-[#DFBE72] font-semibold">騎師數值與減磅（約 20%）：</span>
                    影響開閘容錯、步速耗能控制、直路打鞭增幅與輕磅持續優勢。
                  </div>
                  <div>
                    <span className="text-[#DFBE72] font-semibold">玩家 3D 實戰騎術（約 30%）：</span>
                    善用前駒遮擋省力（-26% 耗能）、彎位貼內欄免蝕位、避免受困卡位並把握直路最後 400 米發力點，可創造評分 +12 分的爆冷奇蹟！
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: 32-FIXTURE SEASON CALENDAR (賽季賽曆) ==================== */}
        {tab === 'calendar' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="font-serif-hk text-2xl font-bold text-[#F5F2EA] flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-[#C9A24B]" />
                  <span>第 {career.season} 季完整 32 賽日香港賽曆</span>
                </h2>
                <p className="text-xs text-[#B8C7BE] mt-1">
                  依真實香港 9 月開鑼至 7 月煞科編排，涵蓋四歲打吡系列、浪琴表國際賽事與海外一級賽遠征窗口。
                </p>
              </div>
              <div className="text-xs text-[#DFBE72] font-mono-num">
                目前進度：第 {career.week} / 32 賽日
              </div>
            </div>

            <div className="bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#0B221A] border-b border-[#C9A24B]/25 text-[11px] text-[#DFBE72]">
                      <th className="py-3 px-4">賽日</th>
                      <th className="py-3 px-3">月份日期</th>
                      <th className="py-3 px-3">賽事日名稱</th>
                      <th className="py-3 px-3">主場地</th>
                      <th className="py-3 px-3">香港焦點大賽</th>
                      <th className="py-3 px-4">海外一級賽遠征邀請</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#C9A24B]/12">
                    {HK_SEASON_CALENDAR.map((f) => {
                      const isCurrent = f.week === career.week;
                      const isPast = f.week < career.week;
                      return (
                        <tr
                          key={f.week}
                          className={
                            isCurrent
                              ? 'bg-[#194B3A] text-[#F5F2EA] font-semibold'
                              : isPast
                              ? 'text-[#B8C7BE]/55'
                              : 'text-[#D4DFD8] hover:bg-[#143B2E]/50'
                          }
                        >
                          <td className="py-2.5 px-4 font-mono-num whitespace-nowrap">
                            W{String(f.week).padStart(2, '0')}
                            {isCurrent && <span className="text-[#DFBE72] ml-1.5">◀ 本週</span>}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{f.dateLabel}</td>
                          <td className="py-2.5 px-3">{f.meetingName}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {RACECOURSES[f.primaryCourse].name}
                          </td>
                          <td className="py-2.5 px-3">
                            {f.featureRaceName ? (
                              <span className={f.featureRaceClass === 'G1' ? 'text-[#DFBE72] font-semibold' : ''}>
                                {f.featureRaceName}
                                <span className="text-xs opacity-80 ml-1.5 font-mono-num">
                                  {f.featureRaceClass} · {f.featureDistance}m
                                </span>
                              </span>
                            ) : (
                              <span className="text-[#B8C7BE]/50">常規讓磅賽</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            {f.internationalInvite ? (
                              <div className="text-xs">
                                <span className="text-[#DFBE72] font-semibold">
                                  {f.internationalInvite.raceName}
                                </span>
                                <div className="text-[11px] text-[#B8C7BE] font-mono-num">
                                  門檻：知名度 {f.internationalInvite.minReputation} 且 {f.internationalInvite.minWins} 勝
                                </div>
                              </div>
                            ) : (
                              <span className="text-[#B8C7BE]/40">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 6 Real-Inspired Racecourse Atlas */}
            <div className="space-y-4">
              <div>
                <h3 className="font-serif-hk text-xl font-bold text-[#F5F2EA]">世界與香港六大實景 3D 賽道圖鑑</h3>
                <p className="text-xs text-[#B8C7BE] mt-1">
                  可隨時點擊各賽道進行不計入生涯戰績的「3D 實景試騎」，提前熟悉沙田、快活谷夜賽、日本盃上坡與隆尚假直路。
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {RACECOURSE_LIST.map((rc) => (
                  <div
                    key={rc.id}
                    className="bg-[#0F2D23] border border-[#C9A24B]/22 rounded-lg p-5 flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2.5">
                      <div>
                        <div className="text-[11px] text-[#DFBE72]">{rc.region}</div>
                        <h4 className="font-serif-hk text-base font-bold text-[#F5F2EA]">{rc.name}</h4>
                      </div>
                      <CourseDiagramSvg course={rc} variant="dark" compact />
                      <div className="text-[11px] text-[#B8C7BE] font-mono-num">
                        {rc.characteristics.join(' · ')}
                      </div>
                      <p className="text-xs text-[#C7D4CC] leading-relaxed">{rc.tacticalNote}</p>
                    </div>
                    <button
                      onClick={() => onStartTrialCourse(rc.id)}
                      className="w-full py-2 text-xs font-semibold bg-[#143B2E] hover:bg-[#C9A24B] text-[#DFBE72] hover:text-[#081C15] border border-[#C9A24B]/35 rounded transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>進入 3D 實景試騎</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 5: HALL OF FAME & TROPHIES (生涯榮譽) ==================== */}
        {tab === 'honors' && (
          <div className="space-y-8">
            {/* Happy Valley Floodlit Night Showcase Banner */}
            <div className="relative rounded-lg overflow-hidden border border-[#C9A24B]/35 min-h-[220px] flex items-end">
              <div className="absolute inset-0">
                {!hvImgError ? (
                  <img
                    src={HAPPY_VALLEY_IMG}
                    alt="香港跑馬地馬場夜賽璀璨射燈與灣仔天際線"
                    referrerPolicy="no-referrer"
                    onError={() => setHvImgError(true)}
                    className="w-full h-full object-cover object-center opacity-60"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-r from-[#0B261E] to-[#13293D]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#081C15] via-[#081C15]/70 to-transparent" />
              </div>

              <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div>
                  <div className="text-xs text-[#DFBE72] tracking-wider">騎師榮譽殿堂</div>
                  <h2 className="font-serif-hk text-3xl font-bold text-[#F5F2EA] mt-1">
                    {career.jockeyName} · 生涯總覽
                  </h2>
                  <div className="text-sm text-[#D4DFD8] mt-1">
                    {title} · 勝率 <span className="font-mono-num text-[#DFBE72]">{winRate}%</span> · 總獎金分成{' '}
                    <span className="font-mono-num text-[#F5F2EA]">
                      HK$ {career.totalEarningsHKD.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-6 font-mono-num text-center">
                  <div>
                    <div className="text-2xl font-bold text-[#DFBE72]">{career.totalWins}</div>
                    <div className="text-[11px] text-[#B8C7BE]">冠軍</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-[#F5F2EA]">{career.totalSeconds}</div>
                    <div className="text-[11px] text-[#B8C7BE]">亞軍</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-[#F5F2EA]">{career.totalThirds}</div>
                    <div className="text-[11px] text-[#B8C7BE]">季軍</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-[#DFBE72]">{career.trophies.length}</div>
                    <div className="text-[11px] text-[#B8C7BE]">大賽獎盃</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Trophy Cabinet */}
            <div className="space-y-4">
              <h3 className="font-serif-hk text-xl font-bold text-[#F5F2EA] flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[#C9A24B]" />
                <span>大賽錦標陳列室（級際賽、打吡與海外 G1）</span>
              </h3>

              {career.trophies.length === 0 ? (
                <div className="bg-[#0F2D23] border border-[#C9A24B]/20 rounded-lg p-7 text-sm text-[#B8C7BE]">
                  尚未贏得級際賽或焦點大賽錦標。持續在沙田與快活谷累積頭馬、提升各大馬房信任度，挑戰香港打吡大賽、浪琴表香港盃、日本盃與凱旋門大賽吧！
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {career.trophies.map((tr) => (
                    <div
                      key={tr.id}
                      className="bg-[#0F2D23] border border-[#DFBE72]/50 rounded-lg p-5 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs text-[#DFBE72]">
                        <span>{getRaceClassLabel(tr.raceClass)}</span>
                        <span>{tr.dateLabel}</span>
                      </div>
                      <div className="font-serif-hk text-lg font-bold text-[#F5F2EA] flex items-center gap-2">
                        <Award className="w-4 h-4 text-[#DFBE72] shrink-0" />
                        <span>{tr.raceName}</span>
                      </div>
                      <div className="text-xs text-[#C7D4CC]">
                        策騎「{tr.horseName}」 · {RACECOURSES[tr.courseId].name} ·{' '}
                        <span className="font-mono-num">{tr.finishTime.toFixed(2)}s</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Career Race History Table */}
            <div className="space-y-4">
              <h3 className="font-serif-hk text-xl font-bold text-[#F5F2EA]">近期策騎紀錄</h3>
              {career.recentHistory.length === 0 ? (
                <div className="bg-[#0F2D23] border border-[#C9A24B]/20 rounded-lg p-6 text-sm text-[#B8C7BE]">
                  尚無完賽紀錄，請前往「本週賽程」展開您的首場香港 3D 賽事。
                </div>
              ) : (
                <div className="bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-[#0B221A] border-b border-[#C9A24B]/20 text-[11px] text-[#DFBE72]">
                        <th className="py-3 px-4">賽季/日期</th>
                        <th className="py-3 px-3">賽事名稱</th>
                        <th className="py-3 px-3">場地/路程</th>
                        <th className="py-3 px-3">坐騎（評分）</th>
                        <th className="py-3 px-3 text-center">名次</th>
                        <th className="py-3 px-3 text-right">完成時間</th>
                        <th className="py-3 px-4 text-right">騎師分成</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {career.recentHistory.map((h, i) => (
                        <tr key={i} className="hover:bg-[#143B2E]/50">
                          <td className="py-2.5 px-4 font-mono-num whitespace-nowrap text-[#B8C7BE]">
                            S{h.season} W{h.week} · {h.dateLabel}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#F5F2EA]">
                            {h.raceName}
                            <span className="text-xs text-[#B8C7BE] ml-1.5">{h.raceClass}</span>
                          </td>
                          <td className="py-2.5 px-3 text-[#C7D4CC] whitespace-nowrap">
                            {h.courseName} · <span className="font-mono-num">{h.distance}m</span>
                          </td>
                          <td className="py-2.5 px-3 text-[#F5F2EA]">
                            {h.horseName}{' '}
                            <span className="font-mono-num text-xs text-[#B8C7BE]">({h.horseRating})</span>
                          </td>
                          <td
                            className={`py-2.5 px-3 text-center font-mono-num font-bold ${
                              h.position === 1
                                ? 'text-[#DFBE72]'
                                : h.position <= 3
                                ? 'text-[#72D6A3]'
                                : 'text-[#F5F2EA]'
                            }`}
                          >
                            {h.position} / {h.fieldSize}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-[#C7D4CC]">
                            {h.finishTime.toFixed(2)}s
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num text-[#DFBE72]">
                            HK$ {h.prizeWon.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Save Management, Backup & Retirement Controls (No window.confirm) */}
            <div className="pt-6 border-t border-[#C9A24B]/20 space-y-4">
              {importStatus && (
                <div className="px-4 py-2.5 bg-[#143B2E] border border-[#C9A24B]/45 rounded text-xs text-[#DFBE72]">
                  {importStatus}
                </div>
              )}

              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                <div className="text-xs text-[#B8C7BE] leading-relaxed">
                  生涯進度已自動雙重保存於瀏覽器本機儲存與離線資料庫（重開不會消失）。亦可隨時匯出 JSON 備份或宣布光榮掛靴退休。
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={handleExportSave}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#143B2E] hover:bg-[#1E5442] border border-[#C9A24B]/35 text-[#DFBE72] rounded transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>匯出存檔</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#143B2E] hover:bg-[#1E5442] border border-[#C9A24B]/35 text-[#F5F2EA] rounded transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#C9A24B]" />
                    <span>匯入存檔</span>
                  </button>

                  <button
                    onClick={() => setConfirmRetireOpen(true)}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] rounded transition-colors whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>光榮退休</span>
                  </button>

                  {!confirmReset ? (
                    <button
                      onClick={() => setConfirmReset(true)}
                      className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#E5594D] hover:text-[#F5F2EA] bg-[#2D1412] hover:bg-[#B8332A] border border-[#B8332A]/60 rounded transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>重置存檔</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#E5594D]">確定清除？</span>
                      <button
                        onClick={() => {
                          setConfirmReset(false);
                          onResetCareer();
                        }}
                        className="px-3 py-1.5 text-xs font-bold bg-[#B8332A] text-[#F5F2EA] rounded hover:bg-[#D13F35]"
                      >
                        確認重置
                      </button>
                      <button
                        onClick={() => setConfirmReset(false)}
                        className="px-2.5 py-1.5 text-xs text-[#B8C7BE] hover:text-[#F5F2EA]"
                      >
                        取消
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ==================== CELEBRATORY CAREER GROWTH MILESTONE POPUP ==================== */}
      {career.pendingMilestones.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#0F2D23] border-2 border-[#DFBE72] rounded-xl p-6 sm:p-7 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#DFBE72] tracking-wider">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{career.pendingMilestones[0].badge}</span>
            </div>
            <h2 className="font-serif-hk text-2xl font-bold text-[#F5F2EA]">
              {career.pendingMilestones[0].title}
            </h2>
            <p className="text-sm text-[#D4DFD8] leading-relaxed">
              {career.pendingMilestones[0].description}
            </p>
            <button
              onClick={() => onDismissMilestone(career.pendingMilestones[0].id)}
              className="w-full py-3 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-sm rounded-lg transition-colors"
            >
              收悉並繼續策騎生涯
            </button>
          </div>
        </div>
      )}

      {/* ==================== TWO-STEP RETIREMENT CONFIRMATION MODAL ==================== */}
      {confirmRetireOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#0F2D23] border border-[#C9A24B]/60 rounded-xl p-6 sm:p-7 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#DFBE72]">
              <Flag className="w-4 h-4" />
              <span>香港賽馬會騎師掛靴申請</span>
            </div>
            <h2 className="font-serif-hk text-xl font-bold text-[#F5F2EA]">
              確定於 {career.age} 歲光榮退休嗎？
            </h2>
            <p className="text-sm text-[#C7D4CC] leading-relaxed">
              掛靴後將會立即生成「{career.jockeyName}」完整職業生涯榮譽總結（不可再出賽本檔，惟可匯出紀念存檔或展開新騎師生涯）。
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => {
                  setConfirmRetireOpen(false);
                  onRetireCareer();
                }}
                className="flex-1 py-2.5 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-sm rounded-lg"
              >
                確認光榮退休
              </button>
              <button
                onClick={() => setConfirmRetireOpen(false)}
                className="px-5 py-2.5 bg-[#12372C] hover:bg-[#194A3B] text-[#F5F2EA] text-sm rounded-lg border border-white/10"
              >
                再戰沙田
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
