import { useEffect, useState } from 'react';
import {
  ActiveRaceConfig,
  CareerState,
  GameDifficulty,
  JockeyArchetype,
  JockeyStats,
  RaceResult,
  RacecourseId,
  ReplayData,
  RideOffer,
} from './types/game';
import {
  OffWeekActionType,
  advanceToNextWeek,
  applyRaceResultToCareer,
  clearSavedCareer,
  createNewCareer,
  dismissMilestone,
  fastForwardToNextRide,
  importCareerJson,
  loadSavedCareer,
  performOffWeekAction,
  recoverCareerFromIndexedDb,
  retireCareer,
} from './state/careerStore';
import { buildActiveRaceConfig, buildTrialRaceConfig } from './data/trainersAndHorses';
import { WelcomeScreen } from './components/WelcomeScreen';
import { CareerDashboard } from './components/CareerDashboard';
import { RacecardModal } from './components/RacecardModal';
import { Race3DView } from './components/Race3DView';
import { PostRaceReport } from './components/PostRaceReport';

type AppScreen = 'welcome' | 'dashboard' | 'racing' | 'post_race';

export default function App() {
  const [career, setCareer] = useState<CareerState | null>(() => loadSavedCareer());
  const [screen, setScreen] = useState<AppScreen>(() => (loadSavedCareer() ? 'dashboard' : 'welcome'));
  const [pendingRaceConfig, setPendingRaceConfig] = useState<ActiveRaceConfig | null>(null);
  const [activeRaceConfig, setActiveRaceConfig] = useState<ActiveRaceConfig | null>(null);
  const [lastRaceResult, setLastRaceResult] = useState<RaceResult | null>(null);
  const [lastReplay, setLastReplay] = useState<ReplayData | null>(null);
  const [isWatchingReplay, setIsWatchingReplay] = useState(false);
  const [lastWasTrial, setLastWasTrial] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  });

  const handleToggleFullscreen = async () => {
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void>;
      };
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      } else {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch {
      // Ignore browser permission restrictions cleanly
    }
  };

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyF') return;
      if (screen === 'racing' || isWatchingReplay) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      e.preventDefault();
      void handleToggleFullscreen();
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    window.addEventListener('keydown', onGlobalKey);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
      window.removeEventListener('keydown', onGlobalKey);
    };
  }, [screen, isWatchingReplay]);

  // Automatic IndexedDB fallback recovery if localStorage was cleared between restarts
  useEffect(() => {
    if (career) return;
    let cancelled = false;
    recoverCareerFromIndexedDb().then((recovered) => {
      if (!cancelled && recovered) {
        setCareer(recovered);
        setScreen('dashboard');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [career]);

  const handleStartNewCareer = (
    name: string,
    archetype: JockeyArchetype,
    mentorId: string,
    difficulty: GameDifficulty
  ) => {
    const fresh = createNewCareer(name, archetype, mentorId, difficulty);
    setCareer(fresh);
    setActionFeedback(null);
    setScreen('dashboard');
  };

  const handleContinueCareer = () => {
    if (career) {
      setScreen('dashboard');
    }
  };

  const handleImportCareer = (json: string): boolean => {
    const imported = importCareerJson(json);
    if (!imported) return false;
    setCareer(imported);
    setActionFeedback('已成功還原匯入的騎師生涯存檔。');
    setScreen('dashboard');
    return true;
  };

  const handleSelectOffer = (offer: RideOffer) => {
    if (!career || career.retired) return;
    if (career.actionPoints <= 0) {
      setActionFeedback('本週行動點已用盡（0 / 2），比賽一場會消耗 1 點行動點，請先推進至下一個賽馬日。');
      return;
    }
    const raceCfg = buildActiveRaceConfig(offer, career);
    setPendingRaceConfig(raceCfg);
  };

  const handleStartTrialCourse = (courseId: RacecourseId) => {
    if (!career || career.retired) return;
    const trialCfg = buildTrialRaceConfig(courseId, career);
    setPendingRaceConfig(trialCfg);
  };

  const handleStart3DRace = () => {
    if (!pendingRaceConfig) return;
    if (!pendingRaceConfig.isTrial && (!career || career.actionPoints <= 0)) {
      setPendingRaceConfig(null);
      setActionFeedback('本週行動點不足，請推進至下一個賽馬日。');
      return;
    }
    setLastReplay(null);
    setIsWatchingReplay(false);
    setActiveRaceConfig(pendingRaceConfig);
    setPendingRaceConfig(null);
    setScreen('racing');
  };

  const handleRaceComplete = (result: RaceResult, replay: ReplayData) => {
    if (!career) return;
    const wasTrial = Boolean(activeRaceConfig?.isTrial);
    setLastWasTrial(wasTrial);
    if (!wasTrial) {
      const updated = applyRaceResultToCareer(career, result);
      setCareer(updated);
    }
    setLastRaceResult(result);
    setLastReplay(replay);
    setIsWatchingReplay(false);
    setActiveRaceConfig(null);
    setScreen('post_race');
  };

  const handleRaceAbort = () => {
    setActiveRaceConfig(null);
    setIsWatchingReplay(false);
    setScreen('dashboard');
  };

  const handleOffWeekAction = (
    action: OffWeekActionType,
    options?: { trainerId?: string; statFocus?: keyof JockeyStats }
  ) => {
    if (!career) return;
    const { updated, feedback } = performOffWeekAction(career, action, options);
    setCareer(updated);
    setActionFeedback(feedback);
  };

  const handleAdvanceWeek = () => {
    if (!career) return;
    const next = advanceToNextWeek(career);
    setCareer(next);
    setActionFeedback(null);
  };

  const handleFastForward = () => {
    if (!career) return;
    const next = fastForwardToNextRide(career);
    setCareer(next);
    setActionFeedback(
      next.weeklyOffers.length > 0
        ? `已自動快轉至第 ${next.week} 賽日，並收到 ${next.weeklyOffers.length} 份策騎聘約！`
        : `已推進至第 ${next.week} 賽日。`
    );
  };

  const handleDismissMilestone = (milestoneId: string) => {
    if (!career) return;
    setCareer(dismissMilestone(career, milestoneId));
  };

  const handleRetireCareer = () => {
    if (!career) return;
    setCareer(retireCareer(career));
    setActionFeedback(null);
  };

  const handleResetCareer = () => {
    clearSavedCareer();
    setCareer(null);
    setPendingRaceConfig(null);
    setActiveRaceConfig(null);
    setLastRaceResult(null);
    setLastReplay(null);
    setIsWatchingReplay(false);
    setActionFeedback(null);
    setScreen('welcome');
  };

  if (screen === 'welcome' || !career) {
    return (
      <WelcomeScreen
        existingCareer={career}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onContinue={handleContinueCareer}
        onStartNew={handleStartNewCareer}
        onImportCareer={handleImportCareer}
      />
    );
  }

  if (isWatchingReplay && lastReplay) {
    return (
      <Race3DView
        config={lastReplay.config}
        replayData={lastReplay}
        onComplete={() => {}}
        onAbort={() => setIsWatchingReplay(false)}
      />
    );
  }

  if (screen === 'racing' && activeRaceConfig) {
    return (
      <Race3DView
        config={activeRaceConfig}
        onComplete={handleRaceComplete}
        onAbort={handleRaceAbort}
      />
    );
  }

  if (screen === 'post_race' && lastRaceResult) {
    return (
      <PostRaceReport
        result={lastRaceResult}
        isTrial={lastWasTrial}
        hasReplay={Boolean(lastReplay && lastReplay.frames.length > 1)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onWatchReplay={() => setIsWatchingReplay(true)}
        onContinue={() => {
          setLastRaceResult(null);
          setLastReplay(null);
          setIsWatchingReplay(false);
          setScreen('dashboard');
        }}
      />
    );
  }

  return (
    <>
      <CareerDashboard
        career={career}
        actionFeedback={actionFeedback}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onSelectOffer={handleSelectOffer}
        onStartTrialCourse={handleStartTrialCourse}
        onOffWeekAction={handleOffWeekAction}
        onAdvanceWeek={handleAdvanceWeek}
        onFastForward={handleFastForward}
        onDismissMilestone={handleDismissMilestone}
        onRetireCareer={handleRetireCareer}
        onImportCareer={handleImportCareer}
        onResetCareer={handleResetCareer}
      />

      {pendingRaceConfig && (
        <RacecardModal
          config={pendingRaceConfig}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onStartRace={handleStart3DRace}
          onCancel={() => setPendingRaceConfig(null)}
        />
      )}
    </>
  );
}
