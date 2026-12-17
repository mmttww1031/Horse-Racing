import React from 'react';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  TrendingUp,
  AlertCircle,
  ShieldAlert,
  Play,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { JockeyStats, RaceResult, getRaceClassLabel } from '../types/game';
import { RACECOURSES } from '../data/racecourses';

interface PostRaceReportProps {
  result: RaceResult;
  isTrial?: boolean;
  hasReplay?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onWatchReplay?: () => void;
  onContinue: () => void;
}

const STAT_LABELS: Record<keyof JockeyStats, string> = {
  gate: '出閘反應',
  pace: '步速判斷',
  whip: '催策推騎',
  balance: '平衡走位',
  positioning: '走位意識',
  affinity: '馬匹親和',
};

export const PostRaceReport: React.FC<PostRaceReportProps> = ({
  result,
  isTrial = false,
  hasReplay = false,
  isFullscreen = false,
  onToggleFullscreen,
  onWatchReplay,
  onContinue,
}) => {
  const course = RACECOURSES[result.offer.courseId];
  const isWin = result.playerPosition === 1;
  const isPlace = result.playerPosition <= 3;

  const statEntries = Object.entries(result.statDeltas).filter(
    ([, val]) => typeof val === 'number' && val !== 0
  ) as [keyof JockeyStats, number][];

  const xpEntries = Object.entries(result.statXpGains || {}).filter(
    ([, val]) => typeof val === 'number' && val > 0
  ) as [keyof JockeyStats, number][];

  return (
    <div className="min-h-screen w-full bg-[#081C15] text-[#F5F2EA] py-8 px-4 sm:px-6 overflow-y-auto">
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
        {/* Top Outcome Banner */}
        <div className="bg-[#0F2D23] border border-[#C9A24B]/40 rounded-lg p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="text-xs text-[#DFBE72] tracking-wider">
              {isTrial ? '3D 實景試騎模擬賽果（不計入正式生涯）' : '賽事正式賽果'} · {course.name} ·{' '}
              {result.offer.distance} 米 · {getRaceClassLabel(result.offer.raceClass)}
            </div>
            <h1 className="font-serif-hk text-3xl sm:text-4xl font-bold text-[#F5F2EA]">
              {isWin
                ? `頭馬凱旋！勇奪《${result.offer.raceName}》冠軍`
                : isPlace
                ? `跑入三甲！取得第 ${result.playerPosition} 名`
                : `第 ${result.playerPosition} 名完賽 · 《${result.offer.raceName}》`}
            </h1>
            <p className="text-sm text-[#B8C7BE]">
              坐騎：{result.offer.horse.name}（評分 {result.offer.horse.rating}） · 練馬師：
              {result.offer.trainer.name} · 完賽締速{' '}
              <span className="font-mono-num text-[#F5F2EA] font-semibold">
                {result.finishTime.toFixed(2)} 秒
              </span>
            </p>
          </div>

          <div className="flex items-center gap-6 shrink-0 border-t md:border-t-0 md:border-l border-[#C9A24B]/25 pt-4 md:pt-0 md:pl-6">
            <div className="text-center">
              <div className="text-xs text-[#B8C7BE]">最終名次</div>
              <div className="font-mono-num text-4xl font-bold text-[#DFBE72]">
                第 {result.playerPosition} 名
              </div>
              <div className="text-xs text-[#B8C7BE] font-mono-num">共 {result.fieldSize} 駒</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#B8C7BE]">
                {isTrial ? '模擬試騎狀態' : '騎師獎金分成'}
              </div>
              <div className="font-mono-num text-xl font-bold text-[#F5F2EA]">
                {isTrial ? '自由練習' : `HK$ ${result.prizeMoneyShareHKD.toLocaleString()}`}
              </div>
              {!isTrial && (
                <div className="text-xs text-[#72D6A3] font-mono-num mt-0.5">
                  知名度 {result.reputationDelta >= 0 ? `+${result.reputationDelta}` : result.reputationDelta} · 信任度{' '}
                  {result.trainerTrustDelta >= 0 ? `+${result.trainerTrustDelta}` : result.trainerTrustDelta}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Milestone Achievement Alert (e.g. Apprentice Claim Drop or Graduation) */}
        {result.newMilestoneText && (
          <div className="bg-[#1A3F30] border border-[#DFBE72] rounded-lg px-5 py-4 flex items-center gap-3">
            <Award className="w-6 h-6 text-[#DFBE72] shrink-0" />
            <div className="text-sm font-semibold text-[#F5F2EA]">{result.newMilestoneText}</div>
          </div>
        )}

        {/* HKJC Stewards' Inquiry Ruling Alert */}
        {result.stewardRuling !== 'none' ? (
          <div
            className={`rounded-lg px-5 py-4 flex items-start gap-3.5 border ${
              result.stewardRuling === 'demoted'
                ? 'bg-[#3C1414]/90 border-[#E5594D]'
                : 'bg-[#3A2711]/90 border-[#D49B38]'
            }`}
          >
            <ShieldAlert
              className={`w-6 h-6 shrink-0 mt-0.5 ${
                result.stewardRuling === 'demoted' ? 'text-[#FF8A7A]' : 'text-[#F3B749]'
              }`}
            />
            <div className="space-y-1">
              <div className="text-sm font-bold text-[#F5F2EA]">
                {result.stewardRuling === 'demoted'
                  ? '香港賽馬會競賽小組研訊判決：嚴重干擾貶位及罰款'
                  : '香港賽馬會競賽小組研訊判決：不小心策騎警告及罰款'}
              </div>
              <p className="text-xs sm:text-sm text-[#F5F2EA]/90 leading-relaxed">
                {result.stewardSummary}
              </p>
            </div>
          </div>
        ) : (
          result.minorBumpCount > 0 && (
            <div className="bg-[#123629] border border-[#72D6A3]/40 rounded-lg px-5 py-3.5 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#72D6A3] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-[#D4DFD8] leading-relaxed">
                <span className="font-semibold text-[#72D6A3] mr-1.5">競賽小組裁定合規：</span>
                {result.stewardSummary}
              </div>
            </div>
          )
        )}

        {/* Tactical Telemetry & Growth Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Sectional Times & Riding Mechanics Breakdown */}
          <div className="lg:col-span-7 bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg p-6 space-y-5">
            <h2 className="font-serif-hk text-lg font-bold text-[#F5F2EA] pb-3 border-b border-[#C9A24B]/20">
              策騎技術與分段時間報告
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-[#B8C7BE]">最後 400 米締速</div>
                <div className="font-mono-num text-xl font-bold text-[#DFBE72] mt-1">
                  {result.final400mTime.toFixed(2)}s
                </div>
              </div>
              <div>
                <div className="text-xs text-[#B8C7BE]">遮擋省力比例</div>
                <div className="font-mono-num text-xl font-bold text-[#F5F2EA] mt-1">
                  {result.draftingRatioPct}%
                </div>
                <div className="text-[11px] text-[#B8C7BE] font-mono-num">{result.draftingSeconds}s 受庇蔭</div>
              </div>
              <div>
                <div className="text-xs text-[#B8C7BE]">彎道外疊蝕位</div>
                <div className="font-mono-num text-xl font-bold text-[#F5F2EA] mt-1">
                  {result.extraCornerMeters.toFixed(1)}m
                </div>
                <div className="text-[11px] text-[#B8C7BE]">
                  {result.extraCornerMeters < 8 ? '貼欄極佳' : result.extraCornerMeters < 16 ? '走線平穩' : '外疊蝕位偏多'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#B8C7BE]">出閘與用鞭 / 碰撞</div>
                <div className="text-base font-bold text-[#F5F2EA] mt-1">
                  {result.gateBreakGrade === 'perfect'
                    ? '完美彈閘'
                    : result.gateBreakGrade === 'good'
                    ? '出閘順利'
                    : '稍為漏閘'}
                </div>
                <div
                  className={`text-[11px] font-mono-num ${
                    result.whipPenalty || result.stewardRuling !== 'none'
                      ? 'text-[#E5594D]'
                      : 'text-[#B8C7BE]'
                  }`}
                >
                  打鞭 {result.whipCount} 次 ·{' '}
                  {result.severeInterferenceCount > 0
                    ? `嚴重碰撞 ${result.severeInterferenceCount} 次`
                    : result.minorBumpCount > 0
                    ? `輕微擦碰 ${result.minorBumpCount} 次`
                    : '走線清白'}
                </div>
              </div>
            </div>

            {result.sectionalSplits.length > 0 && (
              <div className="pt-3 border-t border-[#C9A24B]/15">
                <div className="text-xs text-[#B8C7BE] mb-2">每 400 米分段時間</div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono-num text-sm">
                  {result.sectionalSplits.map((sec, idx) => (
                    <div key={idx} className="flex items-baseline gap-1.5">
                      <span className="text-xs text-[#B8C7BE]">第 {idx + 1} 段</span>
                      <span
                        className={
                          idx === result.sectionalSplits.length - 1
                            ? 'font-bold text-[#DFBE72]'
                            : 'text-[#F5F2EA]'
                        }
                      >
                        {sec.toFixed(2)}s
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Trainer Tactic Review */}
            <div className="pt-3 border-t border-[#C9A24B]/15 flex items-start gap-3">
              {result.tacticMet ? (
                <CheckCircle2 className="w-5 h-5 text-[#72D6A3] shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-[#DFBE72] shrink-0 mt-0.5" />
              )}
              <div>
                <div className="text-xs font-semibold text-[#F5F2EA]">
                  {result.offer.trainer.name} 賽後評語
                </div>
                <p className="text-xs text-[#B8C7BE] mt-1 leading-relaxed">{result.tacticSummary}</p>
              </div>
            </div>
          </div>

          {/* Right: Jockey Stat Evolution */}
          <div className="lg:col-span-5 bg-[#0F2D23] border border-[#C9A24B]/25 rounded-lg p-6 flex flex-col justify-between space-y-5">
            <div>
              <h2 className="font-serif-hk text-lg font-bold text-[#F5F2EA] pb-3 border-b border-[#C9A24B]/20 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#C9A24B]" />
                <span>騎師實戰成長結算</span>
              </h2>

              {statEntries.length > 0 || xpEntries.length > 0 ? (
                <div className="mt-4 space-y-2.5">
                  {statEntries.map(([key, delta]) => (
                    <div
                      key={`delta-${key}`}
                      className="flex items-center justify-between text-sm py-1.5 border-b border-white/5"
                    >
                      <span className="text-[#F5F2EA] font-medium">{STAT_LABELS[key]}突破</span>
                      <span
                        className={`font-mono-num font-bold ${
                          delta > 0 ? 'text-[#72D6A3]' : 'text-[#E5594D]'
                        }`}
                      >
                        {delta > 0 ? `+${delta} 點` : `${delta} 點`}
                      </span>
                    </div>
                  ))}
                  {xpEntries.map(([key, xp]) => (
                    <div
                      key={`xp-${key}`}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-white/5"
                    >
                      <span className="text-[#D4DFD8]">{STAT_LABELS[key]}實戰熟練累積</span>
                      <span className="font-mono-num font-semibold text-[#DFBE72]">+{xp} XP</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#B8C7BE] mt-4 leading-relaxed">
                  本場表現平穩，累積了寶貴賽場經驗。持續精準出閘、貼欄省位與節奏打鞭，方能穩步精進各項騎術。
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              {hasReplay && onWatchReplay && (
                <button
                  onClick={onWatchReplay}
                  className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-[#143B2E] hover:bg-[#1E5442] text-[#DFBE72] border border-[#C9A24B]/55 font-bold text-sm rounded-md transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>當場 3D 賽事重播（不留存）</span>
                </button>
              )}
              <button
                onClick={onContinue}
                className="w-full flex items-center justify-center gap-2 px-6 py-3.5 bg-[#C9A24B] hover:bg-[#DFBE72] text-[#081C15] font-bold text-sm rounded-md transition-colors"
              >
                <span>返回馬會生涯大廳</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Full Official Standings Table (Ivory HKJC Result Sheet) */}
        <div className="bg-[#F6F3EB] text-[#13251E] rounded-lg border border-[#C9A24B]/50 overflow-hidden">
          <div className="px-6 py-3.5 bg-[#EBE6D9] border-b border-[#13251E]/12 flex items-center justify-between">
            <h3 className="font-serif-hk text-base font-bold text-[#0B261E]">全場正式名次表</h3>
            <span className="text-xs text-[#4A6156]">香港賽馬會計時系統</span>
          </div>
          <div className="px-6 py-3 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#13251E]/15 text-[11px] font-semibold text-[#4A6156]">
                  <th className="py-2 pr-2">名次</th>
                  <th className="py-2 px-2">馬號</th>
                  <th className="py-2 px-2">馬名</th>
                  <th className="py-2 px-2">騎師</th>
                  <th className="py-2 px-2 text-right">評分</th>
                  <th className="py-2 px-2 text-right">獨贏賠率</th>
                  <th className="py-2 px-2 text-right">距離頭馬</th>
                  <th className="py-2 pl-2 text-right">完成時間</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#13251E]/10">
                {result.standings.map((row) => (
                  <tr
                    key={row.clothNumber}
                    className={row.isPlayer ? 'bg-[#C9A24B]/22 font-bold' : ''}
                  >
                    <td className="py-2 pr-2 font-mono-num font-bold">{row.position}</td>
                    <td className="py-2 px-2 font-mono-num">{row.clothNumber}</td>
                    <td className="py-2 px-2">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-xs mr-2 align-middle border border-black/20"
                        style={{ backgroundColor: row.silkPrimary }}
                      />
                      {row.horseName}
                    </td>
                    <td className="py-2 px-2">{row.jockeyName}</td>
                    <td className="py-2 px-2 text-right font-mono-num">{row.rating}</td>
                    <td className="py-2 px-2 text-right font-mono-num">{row.winOdds.toFixed(1)}</td>
                    <td className="py-2 px-2 text-right font-mono-num text-[#4A6156]">
                      {row.marginText}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono-num">
                      {row.finishTime.toFixed(2)}s
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
