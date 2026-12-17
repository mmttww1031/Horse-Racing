import { CalendarFixture, GoingType, RacecourseId, WeatherType } from '../types/game';

/**
 * 完整 32 賽日香港馬季（9 月開鑼至翌年 7 月煞科）
 * 穿插沙田日賽（草地/泥地）、跑馬地夜賽、香港四歲馬經典系列、HKIR、香港打吡及海外 G1 遠征邀請
 */
export const HK_SEASON_CALENDAR: CalendarFixture[] = [
  {
    week: 1,
    monthLabel: '9月',
    dateLabel: '9月上旬',
    meetingName: '馬季開鑼日 · 沙田日賽',
    primaryCourse: 'shatin_turf',
    secondaryCourse: 'shatin_awt',
    isNightMeeting: false,
    featureRaceName: '香港特區行政長官盃',
    featureRaceClass: 'C1',
    featureDistance: 1200,
    featurePurseHKD: 3720000,
  },
  {
    week: 2,
    monthLabel: '9月',
    dateLabel: '9月中旬',
    meetingName: '快活谷開季夜賽',
    primaryCourse: 'happy_valley',
    isNightMeeting: true,
  },
  {
    week: 3,
    monthLabel: '9月',
    dateLabel: '9月下旬',
    meetingName: '沙田草泥混合日賽',
    primaryCourse: 'shatin_awt',
    secondaryCourse: 'shatin_turf',
    isNightMeeting: false,
  },
  {
    week: 4,
    monthLabel: '10月',
    dateLabel: '10月上旬',
    meetingName: '國慶賽馬日 · 沙田',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '國慶盃',
    featureRaceClass: 'G3',
    featureDistance: 1000,
    featurePurseHKD: 4200000,
    internationalInvite: {
      raceName: '法國凱旋門大賽 (Prix de l’Arc de Triomphe)',
      courseId: 'longchamp',
      distance: 2400,
      purseHKD: 42000000,
      minReputation: 780,
      minWins: 80,
      trainerId: 'fr_fabre',
      description: '歐洲草地最高榮譽 2400 米國際一級賽，考驗隆尚假直路與末段氣量。',
    },
  },
  {
    week: 5,
    monthLabel: '10月',
    dateLabel: '10月中旬',
    meetingName: '跑馬地週三夜賽',
    primaryCourse: 'happy_valley',
    isNightMeeting: true,
  },
  {
    week: 6,
    monthLabel: '10月',
    dateLabel: '10月下旬',
    meetingName: '沙田錦標賽馬日',
    primaryCourse: 'shatin_turf',
    secondaryCourse: 'shatin_awt',
    isNightMeeting: false,
    featureRaceName: '東方表行沙田錦標',
    featureRaceClass: 'G2',
    featureDistance: 1600,
    featurePurseHKD: 5350000,
  },
  {
    week: 7,
    monthLabel: '10月',
    dateLabel: '10月底',
    meetingName: '沙田泥地主題夜／黃昏賽',
    primaryCourse: 'shatin_awt',
    isNightMeeting: false,
  },
  {
    week: 8,
    monthLabel: '11月',
    dateLabel: '11月上旬',
    meetingName: '莎莎婦女銀袋日 · 沙田',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '莎莎婦女銀袋賽',
    featureRaceClass: 'G3',
    featureDistance: 1800,
    featurePurseHKD: 4200000,
  },
  {
    week: 9,
    monthLabel: '11月',
    dateLabel: '11月中旬',
    meetingName: '跑馬地國際前哨夜賽',
    primaryCourse: 'happy_valley',
    isNightMeeting: true,
  },
  {
    week: 10,
    monthLabel: '11月',
    dateLabel: '11月下旬',
    meetingName: '中銀香港賽馬日（國際賽前哨戰）',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '中銀香港馬會盃',
    featureRaceClass: 'G2',
    featureDistance: 2000,
    featurePurseHKD: 5350000,
    internationalInvite: {
      raceName: '日本盃 (Japan Cup)',
      courseId: 'tokyo',
      distance: 2400,
      purseHKD: 52000000,
      minReputation: 650,
      minWins: 60,
      trainerId: 'jp_kunieda',
      description: '東京競馬場左轉 2400 米頂級對決，直路 525 米上坡決戰日本群雄。',
    },
  },
  {
    week: 11,
    monthLabel: '12月',
    dateLabel: '12月上旬',
    meetingName: '跑馬地國際騎師錦標賽之夜',
    primaryCourse: 'happy_valley',
    isNightMeeting: true,
    featureRaceName: '國際騎師錦標賽',
    featureRaceClass: 'C2',
    featureDistance: 1650,
    featurePurseHKD: 3120000,
  },
  {
    week: 12,
    monthLabel: '12月',
    dateLabel: '12月中旬',
    meetingName: '浪琴表香港國際賽事 (HKIR)',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '浪琴表香港盃',
    featureRaceClass: 'G1',
    featureDistance: 2000,
    featurePurseHKD: 40000000,
  },
  {
    week: 13,
    monthLabel: '12月',
    dateLabel: '12月下旬',
    meetingName: '聖誕沙田草泥大戰',
    primaryCourse: 'shatin_awt',
    secondaryCourse: 'shatin_turf',
    isNightMeeting: false,
  },
  {
    week: 14,
    monthLabel: '1月',
    dateLabel: '1月1日',
    meetingName: '好運 1 月 1 賽馬日 · 沙田',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '華商會挑戰盃',
    featureRaceClass: 'G3',
    featureDistance: 1400,
    featurePurseHKD: 4200000,
  },
  {
    week: 15,
    monthLabel: '1月',
    dateLabel: '1月上旬',
    meetingName: '跑馬地新年夜賽',
    primaryCourse: 'happy_valley',
    isNightMeeting: true,
  },
  {
    week: 16,
    monthLabel: '1月',
    dateLabel: '1月中旬',
    meetingName: '三冠大賽首關 · 董事盃賽日',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '董事盃',
    featureRaceClass: 'G1',
    featureDistance: 1600,
    featurePurseHKD: 13000000,
  },
  {
    week: 17,
    monthLabel: '1月',
    dateLabel: '1月下旬',
    meetingName: '四歲馬經典系列首關 · 沙田',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '香港經典一哩賽',
    featureRaceClass: 'C1',
    featureDistance: 1600,
    featurePurseHKD: 13000000,
  },
  {
    week: 18,
    monthLabel: '2月',
    dateLabel: '2月上旬',
    meetingName: '農曆新年賽馬日 · 沙田',
    primaryCourse: 'shatin_turf',
    secondaryCourse: 'shatin_awt',
    isNightMeeting: false,
    featureRaceName: '賀年盃',
    featureRaceClass: 'C1',
    featureDistance: 1400,
    featurePurseHKD: 3720000,
  },
  {
    week: 19,
    monthLabel: '2月',
    dateLabel: '2月中旬',
    meetingName: '跑馬地賀歲夜賽',
    primaryCourse: 'happy_valley',
    isNightMeeting: true,
  },
  {
    week: 20,
    monthLabel: '2月',
    dateLabel: '2月下旬',
    meetingName: '香港金盃暨經典盃大賽日',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '花旗銀行香港金盃',
    featureRaceClass: 'G1',
    featureDistance: 2000,
    featurePurseHKD: 13000000,
  },
  {
    week: 21,
    monthLabel: '3月',
    dateLabel: '3月上旬',
    meetingName: '四歲馬經典盃 · 沙田',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '香港經典盃',
    featureRaceClass: 'C1',
    featureDistance: 1800,
    featurePurseHKD: 13000000,
  },
  {
    week: 22,
    monthLabel: '3月',
    dateLabel: '3月中旬',
    meetingName: '跑馬地春夜大戰',
    primaryCourse: 'happy_valley',
    isNightMeeting: true,
  },
  {
    week: 23,
    monthLabel: '3月',
    dateLabel: '3月下旬',
    meetingName: '寶馬香港打吡大賽日',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '寶馬香港打吡大賽',
    featureRaceClass: 'G1',
    featureDistance: 2000,
    featurePurseHKD: 26000000,
  },
  {
    week: 24,
    monthLabel: '4月',
    dateLabel: '4月上旬',
    meetingName: '沙田全天候泥地專場',
    primaryCourse: 'shatin_awt',
    isNightMeeting: false,
  },
  {
    week: 25,
    monthLabel: '4月',
    dateLabel: '4月中旬',
    meetingName: '主席錦標前哨賽日 · 沙田',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '主席錦標',
    featureRaceClass: 'G2',
    featureDistance: 1600,
    featurePurseHKD: 5350000,
  },
  {
    week: 26,
    monthLabel: '4月',
    dateLabel: '4月下旬',
    meetingName: '富衛保險冠軍賽馬日',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '富衛保險女皇盃',
    featureRaceClass: 'G1',
    featureDistance: 2000,
    featurePurseHKD: 28000000,
  },
  {
    week: 27,
    monthLabel: '5月',
    dateLabel: '5月上旬',
    meetingName: '跑馬地初夏夜賽',
    primaryCourse: 'happy_valley',
    isNightMeeting: true,
  },
  {
    week: 28,
    monthLabel: '5月',
    dateLabel: '5月下旬',
    meetingName: '三冠大賽尾關 · 遮打盃賽日',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '渣打冠軍暨遮打盃',
    featureRaceClass: 'G1',
    featureDistance: 2400,
    featurePurseHKD: 13000000,
  },
  {
    week: 29,
    monthLabel: '6月',
    dateLabel: '6月上旬',
    meetingName: '獅子山錦標賽馬日',
    primaryCourse: 'shatin_turf',
    secondaryCourse: 'shatin_awt',
    isNightMeeting: false,
    featureRaceName: '獅子山錦標',
    featureRaceClass: 'G3',
    featureDistance: 1600,
    featurePurseHKD: 4200000,
  },
  {
    week: 30,
    monthLabel: '6月',
    dateLabel: '6月中旬',
    meetingName: '精英盃暨海外遠征週',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '精英盃',
    featureRaceClass: 'G3',
    featureDistance: 1400,
    featurePurseHKD: 4200000,
    internationalInvite: {
      raceName: '皇家雅士谷英皇錦標 (Royal Ascot G1)',
      courseId: 'ascot',
      distance: 2400,
      purseHKD: 35000000,
      minReputation: 720,
      minWins: 70,
      trainerId: 'uk_obrien',
      description: '英國皇家賽馬傳統殿堂，微升草地長直路全面檢驗長途氣量與步速判斷。',
    },
  },
  {
    week: 31,
    monthLabel: '7月',
    dateLabel: '7月上旬',
    meetingName: '香港共慶回歸賽馬日 · 跑馬地',
    primaryCourse: 'happy_valley',
    isNightMeeting: true,
    featureRaceName: '香港回歸盃',
    featureRaceClass: 'C2',
    featureDistance: 1650,
    featurePurseHKD: 3120000,
  },
  {
    week: 32,
    monthLabel: '7月',
    dateLabel: '7月中旬',
    meetingName: '馬季煞科日 · 沙田冠軍之戰',
    primaryCourse: 'shatin_turf',
    isNightMeeting: false,
    featureRaceName: '香港馬主協會錦標',
    featureRaceClass: 'C1',
    featureDistance: 1600,
    featurePurseHKD: 4075000,
  },
];

/**
 * 依據香港真實月份氣候與場地生成天氣與場地掛牌
 */
export function rollWeatherAndGoing(
  week: number,
  courseId: RacecourseId,
  isNight: boolean
): { weather: WeatherType; going: GoingType; windSpeedMps: number } {
  // Rainy months in Hong Kong: Sept (1-3), May-July (27-32); Dry crisp winter: Nov-Feb (8-20)
  const rainChance =
    week <= 3 || week >= 27
      ? 0.42
      : week >= 8 && week <= 20
      ? 0.14
      : 0.28;

  // Longchamp October often yielding/soft!
  const adjustedRain = courseId === 'longchamp' ? 0.55 : courseId === 'ascot' ? 0.35 : rainChance;

  const r = Math.random();
  let weather: WeatherType;
  if (isNight) {
    weather = r < adjustedRain ? 'night_rain' : 'night_clear';
  } else if (r < adjustedRain * 0.42) {
    weather = 'heavy_rain';
  } else if (r < adjustedRain) {
    weather = 'light_rain';
  } else if (r < adjustedRain + 0.24) {
    weather = 'overcast_wind';
  } else {
    weather = 'clear';
  }

  let going: GoingType;
  if (courseId === 'shatin_awt') {
    going = weather === 'heavy_rain' || weather === 'light_rain' ? 'muddy_dirt' : 'standard_dirt';
  } else {
    if (weather === 'heavy_rain' || weather === 'night_rain') {
      going = Math.random() < 0.55 ? 'soft' : 'yielding';
    } else if (weather === 'light_rain') {
      going = 'yielding';
    } else if (weather === 'clear' && Math.random() < 0.45) {
      going = 'good_to_firm';
    } else {
      going = 'good';
    }
  }

  const windSpeedMps =
    weather === 'overcast_wind'
      ? 6 + Math.random() * 5
      : weather === 'heavy_rain'
      ? 4 + Math.random() * 4
      : 1 + Math.random() * 2.5;

  return { weather, going, windSpeedMps };
}
