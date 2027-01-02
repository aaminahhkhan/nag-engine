import { Detector, Signal } from '../types';
import {profileDayKey} from '../../clock/profileDay';
import {prayerVisibleOnDay} from '../../prayers/prayerSchedule';

const PRAYER_DISPLAY: Record<string, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

/**
 * Section E prayer detector covering:
 * - E1: 1st early mark attempt before window_start
 * - E2: repeat early mark attempts (attempt === 2) and 3rd attempt day-lock (locked === true)
 * - E3: prayer window passed unmarked for >= 15 minutes while app is open
 * - E5: all five distinct prayers marked within 1 minute, outside their windows
 */
export const prayerDetector: Detector = (events, state, now, _config, context) => {
  const signals: Signal[] = [];
  const nowMs = now.getTime();

  // 1. E1 / E2: Recent early prayer_marked events (within 15s of now)
  const recentEarly = events
    .filter((ev) => {
      if (ev.type !== 'prayer_marked') return false;
      if (!ev.payload?.early) return false;
      const diff = nowMs - new Date(ev.occurred_at).getTime();
      return diff >= 0 && diff <= 15_000;
    })
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

  if (recentEarly.length > 0) {
    const latest = recentEarly[0];
    const prayerKey = typeof latest.payload?.prayer === 'string' ? latest.payload.prayer : 'prayer';
    const attempt = Number(latest.payload?.attempt ?? 1);
    const locked = Boolean(latest.payload?.locked) || attempt >= 3;

    signals.push({
      id: `prayer_early_${prayerKey}_${attempt}_${new Date(latest.occurred_at).getTime()}`,
      detector: 'prayer_early',
      data: {
        prayer: PRAYER_DISPLAY[prayerKey] ?? prayerKey,
        prayer_key: prayerKey,
        early: true,
        attempt,
        locked,
      },
      confidence: 1.0,
      occurred_at: new Date(latest.occurred_at),
    });
  }

  // 2. E5: Five distinct prayers marked within 1 minute, outside their windows (late / non-early)
  const recentOutsideMarks = events.filter((ev) => {
    if (ev.type !== 'prayer_marked') return false;
    if (ev.payload?.early) return false;
    if (ev.payload?.within_window !== false) return false;
    const diff = nowMs - new Date(ev.occurred_at).getTime();
    return diff >= 0 && diff <= 60_000;
  });

  const outsideByDay=new Map<string,Set<string>>();
  for(const ev of recentOutsideMarks){
    const prayer=ev.payload?.prayer;
    const date=typeof ev.payload?.occurrence_date==='string'?ev.payload.occurrence_date:profileDayKey(ev.occurred_at,state.timezone);
    if(!date||!(typeof prayer==='string'&&prayer in PRAYER_DISPLAY))continue;
    const group=outsideByDay.get(date)??new Set<string>();group.add(prayer);outsideByDay.set(date,group);
  }
  const allFive=[...outsideByDay.entries()].find(([,group])=>group.size===5);
  if(allFive){
    signals.push({id:`prayer_all_five_outside_${allFive[0]}_${Math.floor(nowMs/60000)}`,detector:'prayer_all_five_outside',
      data:{count:allFive[1].size,prayer_date:allFive[0]},confidence:1,occurred_at:now});
  }

  // 3. E3: Prayer window passed unmarked for >= 15 minutes while app is open
  const prayers = context?.prayers ?? [];
  const GRACE_MS = 15 * 60 * 1000;
  const reminded=new Set<string>();
  const todayStr=profileDayKey(now,state.timezone);
  if(!todayStr)return signals;
  for(const h of context?.rule_history??[]){
    const day=h.prayer_date??profileDayKey(h.fired_at,state.timezone);
    if(h.rule_id==='E3_prayer_window_passed'&&day&&h.prayer&&h.fired_at<=now)reminded.add(JSON.stringify([h.prayer,day]));
  }
  for(const p of prayers){
    if(p.status!=='pending'||!prayerVisibleOnDay(p,todayStr,state.timezone??'UTC'))continue;
    if(reminded.has(JSON.stringify([p.prayer,p.occurrence_date])))continue;
    const endMs = new Date(p.window_end).getTime();
    if (Number.isNaN(endMs)) continue;
    if (nowMs - endMs >= GRACE_MS) {
      signals.push({
        id: `prayer_window_passed_${p.prayer}_${p.occurrence_date}`,
        detector: 'prayer_window_passed',
        data: {
          prayer:p.occurrence_date!==todayStr?'last night’s Isha':(PRAYER_DISPLAY[p.prayer] ?? p.prayer),
          ...(p.occurrence_date!==todayStr?{pool_key:'E_previous_isha_unmarked'}:{}),
          prayer_key: p.prayer,
          prayer_date:p.occurrence_date,
          reminder_key:JSON.stringify(['prayer',p.prayer,p.occurrence_date]),
        },
        confidence: 0.95,
        occurred_at: now,
      });
      break; // One reminder at a time (G1)
    }
  }

  return signals;
};

/** Periodic checks may find missed windows, but never replay recent deliberate marks. */
export const prayerWindowDetector:Detector=(events,state,now,config,context)=>
  prayerDetector([],state,now,config,context).filter(signal=>signal.detector==='prayer_window_passed');
