export interface VowCheckinRpcResult {
  ok: boolean;
  already_checked_in?: boolean;
  promise_id?: string;
  result_date?: string;
  result?: 'kept' | 'broken';
  trust_delta?: number;
  trust?: number;
}

export interface VowCheckinUiFeedback {
  checkedInToday: boolean;
  tone: 'success' | 'neutral' | 'error';
  message: string;
}

/**
 * Pure UI-logic formatter for `vow_checkin` RPC responses & errors.
 * Keeps PromisesScreen feedback deterministic and unit-testable.
 */
export function formatVowCheckinFeedback(
  response: VowCheckinRpcResult | null,
  errorMessage?: string | null
): VowCheckinUiFeedback {
  if (errorMessage) {
    return {
      checkedInToday: false,
      tone: 'error',
      message: errorMessage,
    };
  }

  if (!response || !response.ok) {
    return {
      checkedInToday: false,
      tone: 'error',
      message: 'Failed to record vow check-in.',
    };
  }

  if (response.already_checked_in) {
    return {
      checkedInToday: true,
      tone: 'neutral',
      message: 'Already checked in today.',
    };
  }

  const delta = Number(response.trust_delta ?? 0);
  if (response.result === 'kept') {
    if (delta > 0) {
      return {
        checkedInToday: true,
        tone: 'success',
        message: `Kept today (+${delta} trust).`,
      };
    }
    return {
      checkedInToday: true,
      tone: 'neutral',
      message: 'Kept today (daily vow trust cap reached).',
    };
  }

  return {
    checkedInToday: true,
    tone: 'neutral',
    message: 'Marked broke it today (no trust loss).',
  };
}
