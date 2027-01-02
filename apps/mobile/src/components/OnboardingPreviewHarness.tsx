import { useRef, useState } from 'react';
import { Text } from 'react-native';
import PhoneFrame from './PhoneFrame';
import OnboardingModal, { type OnboardingSubmitInput } from './OnboardingModal';

export default function OnboardingPreviewHarness() {
  const [saved, setSaved] = useState<OnboardingSubmitInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attempts = useRef(0);
  return <PhoneFrame>
    <Text>{saved
      ? `Setup complete for ${saved.displayName || 'new player'} · ${saved.gender} · ${saved.prayersEnabled ? 'prayers on' : 'tasks only'} · ${saved.timezone} · ${saved.nagsEnabled?'reminders on':'reminders off'} · attempts ${attempts.current}`
      : 'Offline first-run fixture'}</Text>
    {!saved && <OnboardingModal visible initialName="Sample player" draftOwner="fictional-onboarding" busy={false} error={error}
      onSubmit={async input => {
        attempts.current++;
        await new Promise(resolve => setTimeout(resolve,250));
        if (attempts.current === 1) {
          setError('Offline test: save failed once.');
          return false;
        }
        setSaved(input);
        return true;
      }}/>}
  </PhoneFrame>;
}
