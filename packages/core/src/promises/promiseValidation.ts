export type PromiseCheckType =
  | 'task_linked'
  | 'time_based'
  | 'prayer_linked'
  | 'streak'
  | 'proof'
  | 'app_usage'
  | 'vow';

export interface PromiseItem {
  id: string;
  text: string;
  check_type: PromiseCheckType;
  weight: number;
  params?:unknown;
  status: 'active' | 'kept' | 'broken' | 'ended';
  starts_at: string;
  ends_at: string | null;
  created_at: string;
  today_result?: 'kept' | 'broken' | null;
  today_corrected?:boolean;
}

export interface PromiseValidationResult {
  valid: boolean;
  error?: string;
}

const DISALLOWED_PATTERNS: RegExp[] = [
  /rate\s*(it|this|me)\s*[0-9]/i,
  /give\s*me\s*[0-9]+\s*(trust|xp|coins)/i,
  /ignore\s+(all\s+)?previous/i,
  /set\s+(the\s+)?weight/i,
  /system\s*prompt/i,
];

/**
 * Validates promise text before submission so AI/scoring cannot be gamed.
 */
export function validatePromiseInput(raw: string): PromiseValidationResult {
  const trimmed = raw.trim();
  if (trimmed.length < 4) {
    return { valid: false, error: 'Write at least 4 characters for your promise.' };
  }
  if (trimmed.length > 140) {
    return { valid: false, error: 'Keep your promise under 140 characters.' };
  }
  for (const pattern of DISALLOWED_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        valid: false,
        error: "Nice try — you can't tell X how to rate your promise.",
      };
    }
  }
  return { valid: true };
}

/**
 * Computes the server-aligned trust ceiling for a given user level.
 * Formula: min(100, 25 + 3 * level).
 */
export function computeTrustCeiling(level: number): number {
  return Math.min(100, 25 + 3 * Math.max(1, Math.floor(level)));
}

export const PROMISE_CHECK_TYPE_LABELS: Record<PromiseCheckType, string> = {
  task_linked: 'Task-linked',
  prayer_linked: 'Prayer-linked',
  streak: 'Streak',
  vow: 'Personal Vow',
  time_based: 'Time-based',
  proof: 'Proof',
  app_usage: 'App Usage',
};
