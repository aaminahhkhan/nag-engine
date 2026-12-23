import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { computeStudyReminderPlan,type PlayerCompanionId } from '@foundation/core';
import { syncStudyReminders } from './notifications';
import type { useProjectCards } from './useProjectCards';
import type { ProfileData } from './useLifeQuestData';

export function useStudyReminders(
  userId: string, {ready, cards}: ReturnType<typeof useProjectCards>, profile: ProfileData | null,
  voice:{companion:PlayerCompanionId|null;ready:boolean}={companion:null,ready:true},
) {
  const {companion,ready:voiceReady}=voice;
  const [status, setStatus] = useState('');
  const enabled = !!profile?.onboarded_at && profile.nags_enabled !== false;
  const timeZone = profile?.timezone;
  const quietStart = profile?.quiet_hours_start?.slice(0, 5);
  const quietEnd = profile?.quiet_hours_end?.slice(0, 5);
  useEffect(() => {
    if (Platform.OS === 'web' || !ready || !timeZone || !voiceReady) return;
    let current = true;
    const refresh = () => {
      const plan = computeStudyReminderPlan(cards, userId, new Date(), {enabled, timeZone, quietStart, quietEnd, companion});
      void syncStudyReminders(plan.items, () => current).then(result => {
        if (!current) return;
        setStatus(
          result === 'permission' ? 'Study times are saved. To get alerts, allow LifeQuest notifications in your phone settings.'
            : result === 'error' ? 'Could not update study alerts. Your plan is saved. Reopen LifeQuest to retry.'
            : plan.quietCount > 0 ? 'A study reminder falls in quiet hours. Choose a different time for an alert.'
            : '',
        );
      });
    };
    refresh();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => {current = false; sub.remove();};
  }, [cards, ready, timeZone, enabled, quietStart, quietEnd, userId,companion,voiceReady]);
  return status;
}
