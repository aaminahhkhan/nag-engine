/**
 * Optional room interactions are unlocked by progression, never by hiding
 * essential life-management actions. All unlock decisions are deterministic.
 */
export type UnlockRequirement =
  | Readonly<{ kind: 'level'; minimum: number }>
  | Readonly<{ kind: 'trust'; minimum: number }>
  | Readonly<{ kind: 'discovery'; key: string }>
  | Readonly<{ kind: 'all'; requirements: readonly UnlockRequirement[] }>
  | Readonly<{ kind: 'any'; requirements: readonly UnlockRequirement[] }>;

export type ProgressSnapshot = Readonly<{
  level: number;
  trust: number;
  discoveries: ReadonlySet<string>;
}>;

export type RoomFeature = Readonly<{
  id: string;
  essential: boolean;
  requirement?: UnlockRequirement;
}>;

export type UnlockResult = Readonly<{
  available: boolean;
  reason: 'essential' | 'unlocked' | 'locked';
}>;

export function requirementMet(
  requirement: UnlockRequirement,
  progress: ProgressSnapshot,
): boolean {
  switch (requirement.kind) {
    case 'level': return Number.isFinite(progress.level) && progress.level >= requirement.minimum;
    case 'trust': return Number.isFinite(progress.trust) && progress.trust >= requirement.minimum;
    case 'discovery': return progress.discoveries.has(requirement.key);
    case 'all': return requirement.requirements.every((part) => requirementMet(part, progress));
    case 'any': return requirement.requirements.some((part) => requirementMet(part, progress));
  }
}

export function unlockRoomFeature(
  feature: RoomFeature,
  progress: ProgressSnapshot,
): UnlockResult {
  if (feature.essential) return { available: true, reason: 'essential' };
  const available = !feature.requirement || requirementMet(feature.requirement, progress);
  return { available, reason: available ? 'unlocked' : 'locked' };
}

/** Features for the initial gradual rollout; requirements can be tuned with approval. */
export const ROOM_UNLOCK_EXAMPLES: readonly RoomFeature[] = [
  { id: 'daily-planner', essential: true },
  { id: 'study-desk', essential: true },
  { id: 'private-reminders', essential: true },
  { id: 'paper-airplane', essential: false, requirement: { kind: 'level', minimum: 2 } },
  { id: 'secret-letter', essential: false, requirement: { kind: 'all', requirements: [
    { kind: 'trust', minimum: 4 },
    { kind: 'discovery', key: 'found-hidden-note' },
  ] } },
];
