import React from 'react';
import { CloudRain, Compass, Maximize2, Minimize2, Play, Wind, X } from 'lucide-react';
import {
  ActiveRaceConfig,
  getCoatLabel,
  getGoingLabel,
  getRaceClassLabel,
  getRunningStyleLabel,
  getTacticLabel,
  getWeatherLabel,
} from '../types/game';
import { SilkIcon } from './SilkIcon';
import { CourseDiagramSvg } from './CourseDiagramSvg';

interface RacecardModalProps {
  config: ActiveRaceConfig;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onStartRace: () => void;
  onCancel: () => void;
}

export const RacecardModal: React.FC<RacecardModalProps> = ({
  config,
  isFullscreen = false,
  onToggleFullscreen,
  onStartRace,
  onCancel,
}) => {
  const { offer, course, runners, weather, going, windSpeedMps } = config;
  const playerRunner = runners.find((r) => r.isPlayer)!;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-5xl bg-[#F6F3EB] text-[#13251E] rounded-lg shadow-2xl border border-[#C9A24B]/60 overflow-hidden my-auto">
        {/* Official HKJC Emerald Header */}
        <div className="bg-[#0B261E] text-[#F5F2EA] px-6 py-5 flex items-start justify-between gap-4 border-b-2 border-[#C9A24B]">
          <div>
            <div className="text-xs text-[#DFBE72] tracking-wider">
              {config.isTrial ? '3D 實景試騎排位表（自由練習）' : '官方出賽排位表'} · {course.region} · 總獎金 HK${' '}
              {offer.purseHKD.toLocaleString()}
            </div>
            <h2 className="font-serif-hk text-2xl font-bold mt-1">
              {offer.raceName}
              <span className="text-base font-normal text-[#DFBE72] ml-2.5">
                {getRaceClassLabel(offer.raceClass)}
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#C7D4CC] mt-2">
              <span>{course.name}</span>
              <span>·</span>
              <span className="font-mono-num font-semibold text-[#F5F2EA]">{offer.distance} 米</span>
              <span>·</span>
              <span>場地：{getGoingLabel(going)}</span>
              <span>·</span>
              <span>天氣：{getWeatherLabel(weather)}</span>
              <span>·</span>
              <span className="font-mono-num">風速 {windSpeedMps.toFixed(1)} m/s</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="p-2 text-[#DFBE72] hover:text-[#F5F2EA] rounded transition-colors"
                title={isFullscreen ? '退出全螢幕 (F)' : '全螢幕顯示 (F)'}
                aria-label="切換全螢幕"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
            <button
              onClick={onCancel}
              className="p-2 text-[#B8C7BE] hover:text-[#F5F2EA] rounded transition-colors"
              aria-label="關閉排位表"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tactical Briefing Strip + Visual Track & Elevation Blueprint */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 px-6 py-4 bg-[#EBE6D9] border-b border-[#13251E]/12 items-start">
          <div className="lg:col-span-4 flex items-start gap-3">
            <SilkIcon
              primary={offer.horse.silkPrimary}
              secondary={offer.horse.silkSecondary}
              pattern={offer.horse.silkPattern}
              size={38}
              className="shrink-0 mt-0.5"
            />
            <div className="min-w-0">
              <div className="text-xs text-[#4C6258]">本場坐騎 · {offer.trainer.name}</div>
              <div className="text-base font-bold text-[#13251E]">
                {playerRunner.clothNumber} 號 {offer.horse.name}
                <span className="font-mono-num text-xs font-semibold text-[#8F1D2C] ml-2">
                  評分 {offer.horse.rating}
                </span>
              </div>
              <div className="text-xs text-[#374E44] mt-0.5">
                第 {playerRunner.draw} 檔 · 負磅{' '}
                <span className="font-mono-num font-semibold">{playerRunner.carriedWeightLbs} 磅</span>
                {playerRunner.claimLbs > 0 && (
                  <span className="text-[#0F5C3F] font-semibold">（已減 {playerRunner.claimLbs} 磅）</span>
                )}{' '}
                · {getCoatLabel(offer.horse.coat)} · {getRunningStyleLabel(offer.horse.runningStyle)}跑法
              </div>
              <div className="mt-2 pt-2 border-t border-[#13251E]/10 text-xs text-[#2B4036] space-y-0.5">
                <div className="font-semibold text-[#0B261E] flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#8A6B27]" />
                  <span>指令（目標：前 {offer.expectedFinish} 名）</span>
                </div>
                <p className="leading-relaxed">{getTacticLabel(offer.tacticInstruction)}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 text-xs text-[#2B4036] space-y-1.5">
            <div className="font-semibold text-[#0B261E] flex items-center gap-1.5">
              {weather.includes('rain') ? (
                <CloudRain className="w-3.5 h-3.5 text-[#28527A]" />
              ) : (
                <Wind className="w-3.5 h-3.5 text-[#8A6B27]" />
              )}
              <span>跑道實戰要點</span>
            </div>
            <p className="leading-relaxed">{course.tacticalNote}</p>
            <div className="flex flex-wrap gap-1 pt-0.5">
              {course.characteristics.map((ch, idx) => (
                <span
                  key={idx}
                  className="px-1.5 py-0.5 bg-[#0B261E]/10 text-[#0B261E] rounded text-[10px] font-medium"
                >
                  {ch}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4">
            <CourseDiagramSvg course={course} raceDistanceM={offer.distance} variant="light" compact />
          </div>
        </div>

        {/* Ivory Official Racecard Table (Tabular Numerals, Crisp Hairlines) */}
        <div className="px-6 py-4 max-h-[44vh] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b-2 border-[#0B261E]/20 text-[11px] font-semibold text-[#4A6156]">
                <th className="py-2 pr-2">馬號</th>
                <th className="py-2 pr-3">馬名 / 綵衣</th>
                <th className="py-2 px-2 text-center">檔位</th>
                <th className="py-2 px-2 text-right">負磅</th>
                <th className="py-2 px-2 text-right">評分</th>
                <th className="py-2 px-3">騎師</th>
                <th className="py-2 px-2">跑法</th>
                <th className="py-2 px-2 hidden sm:table-cell">近績</th>
                <th className="py-2 pl-2 text-right">獨贏賠率</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#13251E]/10">
              {runners.map((r) => (
                <tr
                  key={r.id}
                  className={
                    r.isPlayer
                      ? 'bg-[#C9A24B]/18 font-semibold text-[#081C15]'
                      : 'hover:bg-[#EBE6D9]/65'
                  }
                >
                  <td className="py-2.5 pr-2 font-mono-num font-bold">{r.clothNumber}</td>
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2">
                      <SilkIcon
                        primary={r.horse.silkPrimary}
                        secondary={r.horse.silkSecondary}
                        pattern={r.horse.silkPattern}
                        size={22}
                        className="shrink-0"
                      />
                      <span className="truncate">{r.horse.name}</span>
                      {r.isPlayer && (
                        <span className="text-[11px] font-bold text-[#8F1D2C] shrink-0">（本場策騎）</span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono-num">{r.draw}</td>
                  <td className="py-2.5 px-2 text-right font-mono-num">
                    {r.carriedWeightLbs}
                    {r.claimLbs > 0 && (
                      <span className="text-[11px] text-[#0F5C3F] ml-0.5">(-{r.claimLbs})</span>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono-num">{r.horse.rating}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">{r.jockeyName}</td>
                  <td className="py-2.5 px-2 text-xs text-[#3C5349] whitespace-nowrap">
                    {getRunningStyleLabel(r.horse.runningStyle)}
                  </td>
                  <td className="py-2.5 px-2 hidden sm:table-cell font-mono-num text-xs text-[#4A6156]">
                    {r.horse.recentForm.join('-')}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono-num font-bold text-[#8F1D2C]">
                    {r.winOdds.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Controls & 3D Key Guide */}
        <div className="px-6 py-4 bg-[#EBE6D9] border-t border-[#13251E]/12 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-[#3C5349]">
            <span className="font-semibold text-[#0B261E]">馬匹四維指標：</span>
            <span className="font-mono-num ml-1.5">
              速度 {offer.horse.speed} · 爆發 {offer.horse.kick} · 氣量 {offer.horse.stamina} · 場地適應{' '}
              {offer.horse.goingAptitude}
            </span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button
              onClick={onCancel}
              className="px-4 py-2.5 text-sm font-medium text-[#2B4036] hover:text-[#081C15] transition-colors whitespace-nowrap"
            >
              返回重新選擇
            </button>
            <button
              onClick={onStartRace}
              className="flex items-center justify-center gap-2 px-6 py-2.5 bg-[#0B261E] hover:bg-[#143D30] text-[#DFBE72] font-bold text-sm rounded-md border border-[#C9A24B] transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {config.isTrial ? '自由試騎進閘 · 3D 練習' : '策騎進閘 · 進入 3D 實戰 (-1 行動點)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
