import React, { useRef, useState } from 'react';
import { Award, ChevronRight, Maximize2, Minimize2, Play, RotateCcw, Upload } from 'lucide-react';
import {
  CareerState,
  GameDifficulty,
  JockeyArchetype,
  getApprenticeClaim,
  getDifficultyLabel,
  getJockeyTitle,
} from '../types/game';
import { INITIAL_TRAINERS } from '../data/trainersAndHorses';
import { SilkIcon } from './SilkIcon';
import heroShatinImg from '../assets/images/hero_shatin_dawn_1797325150924.jpg';

interface WelcomeScreenProps {
  existingCareer: CareerState | null;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onContinue: () => void;
  onStartNew: (
    name: string,
    archetype: JockeyArchetype,
    mentorId: string,
    difficulty: GameDifficulty
  ) => void;
  onImportCareer?: (json: string) => boolean;
}

const DIFFICULTY_OPTIONS: {
  id: GameDifficulty;
  title: string;
  tag: string;
  summary: string;
}[] = [
  {
    id: 'easy',
    title: '容易',
    tag: '暢快養成',
    summary: '開閘容錯高、體力較寬裕、對手溫和且升班與經驗累積更快。',
  },
  {
    id: 'normal',
    title: '正常',
    tag: '標準平衡',
    summary: '貼近真實香港見習騎師起步難度與沙田、快活谷競技節奏。',
  },
  {
    id: 'hard',
    title: '困難',
    tag: '職人試煉',
    summary: '對手騎師實力更強、體力與競賽小組判罰嚴格，升班考驗極高。',
  },
];

const ARCHETYPES: { id: JockeyArchetype; title: string; summary: string; bonus: string }[] = [
  {
    id: 'pace_master',
    title: '步速大師',
    summary: '天生精準感知馬群節奏，長途與留前鬥後跑法優勢顯著。',
    bonus: '步速判斷 +8 · 走位意識 +4',
  },
  {
    id: 'sprint_finisher',
    title: '直路爆衝',
    summary: '終點直路推騎與打鞭時機凌厲，擅長短途與沙田大直路後發先至。',
    bonus: '催策推騎 +8 · 平衡走位 +2',
  },
  {
    id: 'balanced',
    title: '全面均衡',
    summary: '出閘、走位、推騎均衡發展，適合快速適應沙田草泥與跑馬地急彎。',
    bonus: '六項核心騎術均衡起步',
  },
];

const HERO_IMG = heroShatinImg;

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  existingCareer,
  isFullscreen = false,
  onToggleFullscreen,
  onContinue,
  onStartNew,
  onImportCareer,
}) => {
  const [mode, setMode] = useState<'landing' | 'create'>(existingCareer ? 'landing' : 'create');
  const [name, setName] = useState('陳志傑');
  const [difficulty, setDifficulty] = useState<GameDifficulty>('normal');
  const [archetype, setArchetype] = useState<JockeyArchetype>('balanced');
  const [mentorId, setMentorId] = useState('hk_leung');
  const [imgError, setImgError] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const starterTrainers = INITIAL_TRAINERS.filter((t) =>
    ['hk_leung', 'hk_fong', 'hk_so'].includes(t.id)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStartNew(name.trim() || '陳志傑', archetype, mentorId, difficulty);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportCareer) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportCareer(String(reader.result || ''));
      if (!ok) {
        setImportMsg('存檔格式不正確，無法載入。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="relative min-h-screen w-full bg-[#081C15] text-[#F5F2EA] flex flex-col">
      {onToggleFullscreen && (
        <button
          type="button"
          onClick={onToggleFullscreen}
          className="fixed top-4 right-4 z-30 flex items-center gap-1.5 px-3 py-2 bg-[#0F2D23]/92 hover:bg-[#194A3B] border border-[#C9A24B]/45 text-xs font-medium text-[#DFBE72] rounded-md shadow-lg transition-colors"
          title={isFullscreen ? '退出全螢幕 (F)' : '全螢幕顯示 (F)'}
          aria-label="切換全螢幕"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          <span>{isFullscreen ? '退出全螢幕' : '全螢幕'}</span>
        </button>
      )}
      {/* Full-bleed Atmospheric Sha Tin Dawn Hero */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden px-6 py-12">
        <div className="absolute inset-0 z-0">
          {!imgError ? (
            <img
              src={HERO_IMG}
              alt="香港沙田馬場清晨晨操與馬鞍山晨曦"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover object-center opacity-55"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#0B2E22] via-[#081C15] to-[#1A3528]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#081C15]/95 via-[#081C15]/82 to-[#081C15]/60" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#081C15] via-transparent to-[#081C15]/45" />
        </div>

        <div className="relative z-10 w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Editorial Pitch */}
          <div className="lg:col-span-6 space-y-6">
            <div className="text-xs tracking-[0.22em] text-[#DFBE72] font-medium">
              香港賽馬會見習騎師之路 · 3D 實戰生涯模擬
            </div>

            <h1 className="font-serif-hk text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.15] text-[#F5F2EA]">
              香江策騎錄
            </h1>

            <p className="text-base sm:text-lg text-[#D4DFD8] leading-relaxed max-w-xl">
              由見習騎師減十磅起步，經歷無馬可騎的晨操清晨與第五班冷門突圍；親身駕馭 3D
              第三人稱真實物理賽道，從沙田草泥、快活谷夜賽一路問鼎寶馬香港打吡、日本盃與法國凱旋門大賽。
            </p>

            <div className="grid grid-cols-3 gap-6 pt-4 border-t border-[#C9A24B]/25 max-w-lg">
              <div>
                <div className="font-mono-num text-2xl font-bold text-[#DFBE72]">32</div>
                <div className="text-xs text-[#B8C7BE] mt-0.5">完整香港年度賽日</div>
              </div>
              <div>
                <div className="font-mono-num text-2xl font-bold text-[#DFBE72]">6 座</div>
                <div className="text-xs text-[#B8C7BE] mt-0.5">本地與海外真實賽道</div>
              </div>
              <div>
                <div className="font-mono-num text-2xl font-bold text-[#DFBE72]">-10 磅</div>
                <div className="text-xs text-[#B8C7BE] mt-0.5">真實香港見習減磅制</div>
              </div>
            </div>

            <div className="text-xs text-[#B8C7BE] leading-relaxed pt-2 space-y-1">
              <div className="text-[#DFBE72] font-medium">3D 實戰策騎操控總覽</div>
              <div>
                A / D（左右方向鍵）走位貼欄與移出望空 · W / S（上下方向鍵）調節留力與推騎 · 空白鍵
                把握開閘與直路打鞭 · Shift 伏身遮擋省力
              </div>
            </div>
          </div>

          {/* Right Career Resume or Registration Panel */}
          <div className="lg:col-span-6">
            {existingCareer && mode === 'landing' ? (
              <div className="bg-[#0F2D23]/95 border border-[#C9A24B]/35 rounded-lg p-7 sm:p-8 shadow-2xl space-y-6">
                <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#C9A24B]/20">
                  <div>
                    <div className="text-xs text-[#DFBE72] mb-1">
                      {existingCareer.retired ? '已光榮掛靴退休存檔' : '現行見習／騎師存檔'} ·{' '}
                      {getDifficultyLabel(existingCareer.difficulty)}難度
                    </div>
                    <h2 className="font-serif-hk text-2xl font-bold text-[#F5F2EA]">
                      {existingCareer.jockeyName}
                      <span className="text-sm font-normal text-[#DFBE72] ml-2 font-mono-num">
                        {existingCareer.age} 歲
                      </span>
                    </h2>
                    <div className="text-sm text-[#B8C7BE] mt-1">
                      {getJockeyTitle(
                        existingCareer.totalWins,
                        existingCareer.reputation,
                        existingCareer.trophies.length
                      )}
                    </div>
                  </div>
                  <Award className="w-8 h-8 text-[#C9A24B] shrink-0" />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-1">
                  <div>
                    <div className="text-xs text-[#B8C7BE]">賽季進度</div>
                    <div className="font-mono-num text-lg font-bold text-[#F5F2EA] mt-0.5">
                      第 {existingCareer.season} 季 · W{existingCareer.week}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#B8C7BE]">生涯頭馬</div>
                    <div className="font-mono-num text-lg font-bold text-[#DFBE72] mt-0.5">
                      {existingCareer.totalWins} 勝
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#B8C7BE]">見習減磅</div>
                    <div className="font-mono-num text-lg font-bold text-[#F5F2EA] mt-0.5">
                      {getApprenticeClaim(existingCareer.totalWins) > 0
                        ? `-${getApprenticeClaim(existingCareer.totalWins)} 磅`
                        : '已畢業'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#B8C7BE]">馬壇知名度</div>
                    <div className="font-mono-num text-lg font-bold text-[#F5F2EA] mt-0.5">
                      {existingCareer.reputation}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    onClick={onContinue}
                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3.5 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-sm rounded-md transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>繼續騎師生涯</span>
                  </button>
                  <button
                    onClick={() => setMode('create')}
                    className="flex items-center justify-center gap-2 px-5 py-3.5 bg-[#143B2E] hover:bg-[#1A4B3B] text-[#F5F2EA] border border-[#C9A24B]/30 text-sm font-medium rounded-md transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4 text-[#C9A24B]" />
                    <span>開啟全新生涯</span>
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="bg-[#0F2D23]/95 border border-[#C9A24B]/35 rounded-lg p-7 sm:p-8 shadow-2xl space-y-6"
              >
                <div className="flex items-center justify-between pb-4 border-b border-[#C9A24B]/20">
                  <div>
                    <h2 className="font-serif-hk text-2xl font-bold text-[#F5F2EA]">
                      見習騎師牌照註冊
                    </h2>
                    <p className="text-xs text-[#B8C7BE] mt-1">
                      完成學徒培訓，正式登錄香港賽馬會第 1 馬季
                    </p>
                  </div>
                  {existingCareer && (
                    <button
                      type="button"
                      onClick={() => setMode('landing')}
                      className="text-xs text-[#DFBE72] hover:underline whitespace-nowrap"
                    >
                      返回原存檔
                    </button>
                  )}
                </div>

                {/* Jockey Name */}
                <div className="space-y-2">
                  <label htmlFor="jockey-name" className="block text-xs font-medium text-[#DFBE72]">
                    騎師姓名
                  </label>
                  <input
                    id="jockey-name"
                    type="text"
                    maxLength={12}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="輸入您的騎師姓名"
                    className="w-full px-4 py-2.5 bg-[#081C15] border border-[#C9A24B]/35 rounded-md text-[#F5F2EA] text-sm focus:outline-none focus:border-[#DFBE72]"
                    required
                  />
                </div>

                {/* Game Difficulty */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#DFBE72]">遊戲難度設定</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {DIFFICULTY_OPTIONS.map((opt) => {
                      const active = difficulty === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDifficulty(opt.id)}
                          className={`text-left p-3 rounded-md border transition-colors ${
                            active
                              ? 'bg-[#164234] border-[#DFBE72]'
                              : 'bg-[#081C15]/70 border-[#C9A24B]/20 hover:border-[#C9A24B]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[#F5F2EA]">{opt.title}</span>
                            <span className="text-[11px] font-medium text-[#DFBE72]">{opt.tag}</span>
                          </div>
                          <p className="text-[11px] text-[#B8C7BE] mt-1.5 leading-snug">{opt.summary}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Riding Archetype */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#DFBE72]">騎術天賦風格</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {ARCHETYPES.map((a) => {
                      const active = archetype === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setArchetype(a.id)}
                          className={`text-left p-3 rounded-md border transition-colors ${
                            active
                              ? 'bg-[#164234] border-[#DFBE72]'
                              : 'bg-[#081C15]/70 border-[#C9A24B]/20 hover:border-[#C9A24B]/45'
                          }`}
                        >
                          <div className="text-sm font-semibold text-[#F5F2EA]">{a.title}</div>
                          <div className="text-[11px] text-[#DFBE72] mt-1">{a.bonus}</div>
                          <p className="text-[11px] text-[#B8C7BE] mt-1.5 leading-snug">{a.summary}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mentor Stable */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#DFBE72]">見習隸屬導師馬房</div>
                  <div className="space-y-2">
                    {starterTrainers.map((t) => {
                      const active = mentorId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setMentorId(t.id)}
                          className={`w-full flex items-center gap-3.5 p-3 rounded-md border text-left transition-colors ${
                            active
                              ? 'bg-[#164234] border-[#DFBE72]'
                              : 'bg-[#081C15]/70 border-[#C9A24B]/20 hover:border-[#C9A24B]/45'
                          }`}
                        >
                          <SilkIcon
                            primary={t.silkPrimary}
                            secondary={t.silkSecondary}
                            pattern={t.silkPattern}
                            size={30}
                            className="shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F2EA]">
                              <span>{t.name}</span>
                              <span className="text-xs font-normal text-[#DFBE72]">· {t.title}</span>
                            </div>
                            <div className="text-xs text-[#B8C7BE] truncate mt-0.5">{t.specialty}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 px-6 py-3.5 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-sm rounded-md transition-colors"
                >
                  <span>領取見習騎師牌照 · 踏入沙田馬場</span>
                  <ChevronRight className="w-4 h-4" />
                </button>

                {onImportCareer && (
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
                    <span className="text-xs text-[#B8C7BE]">
                      {importMsg || '已有備份存檔？可直接匯入恢復進度'}
                    </span>
                    <input
                      ref={importRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => importRef.current?.click()}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-[#143B2E] hover:bg-[#1E5442] border border-[#C9A24B]/35 text-xs text-[#DFBE72] rounded"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>匯入存檔</span>
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
