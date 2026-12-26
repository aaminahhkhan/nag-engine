import { describe, expect, it } from 'vitest';
import {
  buildBeatSchedule,
  getRulePriority,
  HomeTaskItem,
  interpolateText,
  RulesEngine,
  selectHomeTasks,
  homePriorityState,
  shouldPreemptInFlightNag,
  sortTasksUrgentFirst,
  TOGGLE_LOCK_DURATION_MS,
  UserState,
  XSessionController,
} from '../src/index';

function makeTask(overrides: Partial<HomeTaskItem> & { id: string; title: string }): HomeTaskItem {
  return {
    task_id: overrides.task_id ?? `task-${overrides.id}`,
    effort: 2,
    important: false,
    occurrence_date: '2026-11-23',
    status: 'pending',
    xp_awarded: 0,
    coins_awarded: 0,
    ...overrides,
  };
}

describe('Home task sorting and slicing', () => {
  const now = new Date('2026-11-23T12:00:00Z');

  it('orders overdue urgent tasks first, then upcoming/important, then unscheduled, then done', () => {
    const tasks: HomeTaskItem[] = [
      makeTask({ id: 'done-1', title: 'Finished early', status: 'done', important: true }),
      makeTask({ id: 'unsched', title: 'Read book' }),
      makeTask({ id: 'upcoming-normal', title: 'Walk', scheduled_at: '2026-11-23T13:00:00Z' }),
      makeTask({ id: 'upcoming-imp', title: 'Exam prep', important: true, scheduled_at: '2026-11-23T14:00:00Z' }),
      makeTask({ id: 'overdue-normal', title: 'Laundry', scheduled_at: '2026-11-23T11:30:00Z' }),
      makeTask({ id: 'overdue-imp', title: 'Pay rent', important: true, scheduled_at: '2026-11-23T11:45:00Z' }),
    ];

    const sorted = sortTasksUrgentFirst(tasks, now);
    expect(sorted.map((t) => t.id)).toEqual([
      'overdue-imp',
      'overdue-normal',
      'upcoming-imp',
      'upcoming-normal',
      'unsched',
      'done-1',
    ]);
  });

  it('shows a single first pending item without overriding protected, unverified, locked or ambiguous time',()=>{
    const due=makeTask({id:'due',title:'Due',important:true,scheduled_at:'2026-11-23T11:00:00Z'});
    const later=makeTask({id:'later',title:'Later',scheduled_at:'2026-11-23T14:00:00Z'});
    const skipped=makeTask({id:'skip',title:'Skipped',status:'skipped',important:true,scheduled_at:'2026-11-23T10:00:00Z'});
    const context={planning:'ready' as const,lockedTaskIds:[]};
    expect(homePriorityState([later,skipped,due],now,context)).toEqual({kind:'priority',id:'due'});
    expect(homePriorityState([later,skipped,due],now,{...context,planning:'protected'})).toEqual({kind:'protected'});
    expect(homePriorityState([later,due],now,{...context,planning:'unverified'})).toEqual({kind:'unverified'});
    expect(homePriorityState([later,due],now,{...context,lockedTaskIds:[due.task_id]})).toEqual({kind:'locked',id:'due'});
    expect(homePriorityState([{...due,scheduled_at:null,schedule_time:'11:00'}],now,context)).toEqual({kind:'clock',id:'due'});
    expect(homePriorityState([skipped,{...due,status:'done'}],now,context)).toEqual({kind:'settled'});
    expect(homePriorityState([],now,context)).toEqual({kind:'empty'});
    expect(due.status).toBe('pending');
  });
  it('slices to 5 rows by default for the Home screen without mutating input', () => {
    const tasks = Array.from({ length: 8 }, (_, idx) =>
      makeTask({ id: `t-${idx}`, title: `Task ${idx}` })
    );
    const home = selectHomeTasks(tasks, now);
    expect(home).toHaveLength(5);
    expect(tasks).toHaveLength(8);
  });
});

describe('{title} handling for gender unset, male, and female', () => {
  it('strips {title} cleanly in all positions with no stray commas or spaces', () => {
    expect(interpolateText('{title}, i’m not a button.', { title: '' })).toBe('i’m not a button.');
    expect(interpolateText('{title}. enough.', { title: '' })).toBe('enough.');
    expect(interpolateText('the whole day is going, {title}.', { title: '' })).toBe('the whole day is going.');
    expect(interpolateText('i’m tired, {title}.', { title: '' })).toBe('i’m tired.');
    expect(interpolateText('hey, {title}, wake up.', { title: '' })).toBe('hey, wake up.');
    expect(interpolateText('hello {title}!', { title: '' })).toBe('hello!');
  });

  it('skips {title} lines when gender is unset if non-title lines exist in the pool', () => {
    const engine = new RulesEngine({
      randomFn: () => 0,
      linePools: {
        A1_taps_1_2: ['{title}, i’m not a button.', 'what.'],
      },
    });
    const now = new Date('2026-11-23T10:00:00Z');
    const nag = engine.evaluate({
      events: [{ type: 'x_poked', occurred_at: now.toISOString() }],
      state: { trust: 20, level: 1, gender: 'unset', nags_enabled: true },
      now,
    });
    expect(nag?.beats[0].text).toBe('what.');
  });

  it('cleanly strips {title} when gender is unset and pool only has {title} lines', () => {
    const engine = new RulesEngine({
      randomFn: () => 0,
      linePools: {
        A1_taps_1_2: ['{title}, i’m not a button.'],
      },
    });
    const now = new Date('2026-11-23T10:00:00Z');
    const nag = engine.evaluate({
      events: [{ type: 'x_poked', occurred_at: now.toISOString() }],
      state: { trust: 20, level: 1, gender: 'unset', nags_enabled: true },
      now,
    });
    expect(nag?.beats[0].text).toBe('i’m not a button.');
    expect(nag?.beats[0].text).not.toMatch(/[,{]/);
  });

  it('interpolates Mr for male and Miss for female', () => {
    const engine = new RulesEngine({
      randomFn: () => 0,
      linePools: {
        A1_taps_1_2: ['{title}, i’m not a button.'],
      },
    });
    const now = new Date('2026-11-23T10:00:00Z');

    const maleNag = engine.evaluate({
      events: [{ type: 'x_poked', occurred_at: now.toISOString() }],
      state: { trust: 20, level: 1, gender: 'male', nags_enabled: true },
      now,
    });
    expect(maleNag?.beats[0].text).toBe('Mr, i’m not a button.');

    const femaleNag = engine.evaluate({
      events: [{ type: 'x_poked', occurred_at: now.toISOString() }],
      state: { trust: 20, level: 1, gender: 'female', nags_enabled: true },
      now,
    });
    expect(femaleNag?.beats[0].text).toBe('Miss, i’m not a button.');
  });
});

describe('XSessionController', () => {
  const baseState: UserState = {
    trust: 20,
    level: 1,
    gender: 'female',
    intensity: 2,
    nags_enabled: true,
  };

  it('escalates pokes from 1 to 12 across flat, irritated, annoyed, and angry tiers', () => {
    const controller = new XSessionController({ randomFn: () => 0 });
    const start = new Date('2026-11-23T10:00:00Z').getTime();

    const ruleIds: string[] = [];
    for (let i = 0; i < 12; i++) {
      const nag = controller.recordPoke({
        now: new Date(start + i * 1000),
        screen: 'home',
        state: baseState,
        tasks: [],
      });
      expect(nag).not.toBeNull();
      ruleIds.push(nag!.rule_id);
    }

    expect(ruleIds[0]).toBe('A1_poke_flat');
    expect(ruleIds[1]).toBe('A1_poke_flat');
    expect(ruleIds[2]).toBe('A1_poke_irritated');
    expect(ruleIds[5]).toBe('A1_poke_annoyed');
    expect(ruleIds[9]).toBe('A1_poke_angry');
    expect(ruleIds[11]).toBe('A1_poke_angry');
  });

  it('reacts to 3, 5, and 6 task flips and locks marking for 2 minutes on flip 6', () => {
    const controller = new XSessionController({ randomFn: () => 0 });
    const start = new Date('2026-11-23T10:00:00Z').getTime();

    const results = [];
    for (let i = 0; i < 6; i++) {
      results.push(
        controller.recordTaskToggle({
          taskId: 'task-gym',
          occurrenceId: 'occ-1',
          taskTitle: 'gym',
          nextStatus: i % 2 === 0 ? 'done' : 'pending',
          now: new Date(start + i * 2000),
          screen: 'home',
          state: baseState,
          tasks: [],
        })
      );
    }

    expect(results[0].nag).toBeNull();
    expect(results[1].nag).toBeNull();
    expect(results[2].nag?.rule_id).toBe('D1_toggle_loop_tier1');
    expect(results[4].nag?.rule_id).toBe('D1_toggle_loop_tier2');
    expect(results[5].nag?.rule_id).toBe('D1_toggle_loop_lock');

    const lockTime = start + 5 * 2000;
    expect(controller.isTaskLocked('task-gym', new Date(lockTime + 1000))).toBe(true);
    expect(controller.isTaskLocked('task-gym', new Date(lockTime + TOGGLE_LOCK_DURATION_MS + 1))).toBe(false);
  });

  it('fires a start reminder and one check-in without repeating on 30s ticks', () => {
    const controller = new XSessionController({ randomFn: () => 0 });
    const tasks = [
      {
        id: 'task-study',
        title: 'study',
        scheduled_at: '2026-11-23T10:02:00Z',
        duration_min: 30,
        status: 'pending' as const,
      },
    ];

    // Before due
    expect(
      controller.evaluateDueTasks({
        now: new Date('2026-11-23T10:01:30Z'),
        screen: 'home',
        state: baseState,
        tasks,
      })
    ).toBeNull();

    // At scheduled time -> Beat 1
    const atTimeNag = controller.evaluateDueTasks({
      now: new Date('2026-11-23T10:02:05Z'),
      screen: 'home',
      state: baseState,
      tasks,
    });
    expect(atTimeNag?.rule_id).toBe('B1_task_due_at_time');
    expect(atTimeNag?.beats).toHaveLength(1);

    // Next 30s tick -> same scheduled occurrence, no duplicate nag
    expect(
      controller.evaluateDueTasks({
        now: new Date('2026-11-23T10:02:35Z'),
        screen: 'home',
        state: baseState,
        tasks,
      })
    ).toBeNull();

    // At planned end + 5 minutes, X can check in once.
    const graceNag = controller.evaluateDueTasks({
      now: new Date('2026-11-23T10:37:05Z'),
      screen: 'home',
      state: baseState,
      tasks,
    });
    expect(graceNag?.rule_id).toBe('B1_task_due_unmarked');
    expect(graceNag?.beats).toHaveLength(1);
    expect(graceNag?.beats[0].text).toBe('So… study. Done, halfway, or did life happen?');

    const schedule = buildBeatSchedule(graceNag!);
    expect(schedule.map((b) => b.showAtOffsetMs)).toEqual([0]);
  });

  const simultaneous = [
    { id: 'a', title: 'Write exam', occurrence_id: 'a-23', scheduled_at: '2026-11-23T10:02:00Z', duration_min: 15 },
    { id: 'b', title: 'Read notes', occurrence_id: 'b-23', scheduled_at: '2026-11-23T10:02:00Z', duration_min: 15 },
  ];
  function due(controller: XSessionController, time: string,
    tasks: Parameters<XSessionController['evaluateDueTasks']>[0]['tasks'] = simultaneous) {
    return controller.evaluateDueTasks({ now: new Date(time), state: baseState, screen: 'home', tasks });
  }

  it('gives both overlapping tasks a start and check-in, once each', () => {
    const controller = new XSessionController({ randomFn: () => 0 });
    expect(due(controller, '2026-11-23T10:02:05Z')).toMatchObject({ task_id: 'a', rule_id: 'B1_task_due_at_time' });
    expect(due(controller, '2026-11-23T10:02:35Z')).toMatchObject({ task_id: 'b', rule_id: 'B1_task_due_at_time' });
    expect(due(controller, '2026-11-23T10:03:05Z')).toBeNull();
    expect(due(controller, '2026-11-23T10:22:05Z')).toMatchObject({ task_id: 'a', rule_id: 'B1_task_due_unmarked' });
    expect(due(controller, '2026-11-23T10:22:35Z')).toMatchObject({ task_id: 'b', rule_id: 'B1_task_due_unmarked' });
    expect(due(controller, '2026-11-23T10:23:05Z')).toBeNull();
  });

  it('does not repeat the first reminder after reopening inside its time window', () => {
    const fired = due(new XSessionController(), '2026-11-23T10:02:05Z')!;
    const reopened = new XSessionController();
    reopened.hydrateFromServer({
      now: new Date('2026-11-23T10:02:20Z'),
      events: [{ type: 'nag_shown', occurred_at: '2026-11-23T10:02:05Z',
        payload: { rule_id: fired.rule_id, task_id: fired.task_id, reminder_key: fired.reminder_key },
      }],
    });
    expect(due(reopened, '2026-11-23T10:02:20Z')?.task_id).toBe('b');
    expect(due(reopened, '2026-11-23T10:02:35Z')).toBeNull();
  });

  it('does not let yesterday’s completion hide the next occurrence of a recurring task', () => {
    const controller = new XSessionController();
    const today = [{ ...simultaneous[0], occurrence_id: 'a-24', scheduled_at: '2026-11-24T10:02:00Z' }];
    controller.hydrateFromServer({
      now: new Date('2026-11-24T10:01:00Z'),
      events: [{ type: 'task_completed', occurred_at: '2026-11-23T10:03:00Z',
        payload: { task_id: 'a', occurrence_id: 'a-23' },
      }],
    });
    expect(due(controller, '2026-11-24T10:02:05Z', today)?.task_id).toBe('a');
  });

  it('treats a moved reminder as new but does not remind for completed or removed tasks', () => {
    const controller = new XSessionController();
    expect(due(controller, '2026-11-23T10:02:05Z', [simultaneous[0]])?.task_id).toBe('a');
    const moved = { ...simultaneous[0], scheduled_at: '2026-11-23T10:06:00Z' };
    expect(due(controller, '2026-11-23T10:04:00Z', [moved])).toBeNull();
    expect(due(controller, '2026-11-23T10:06:05Z', [{ ...moved, status: 'done' }])).toBeNull();
    expect(due(controller, '2026-11-23T10:06:05Z', [])).toBeNull();
    expect(due(controller, '2026-11-23T10:06:05Z', [moved])?.task_id).toBe('a');
  });

  it('requests unmark when 6-flip lock triggers on a done state and leaves task unmarked + locked', () => {
    const controller = new XSessionController({ randomFn: () => 0 });
    const start = new Date('2026-11-23T10:00:00Z').getTime();

    // Start from done -> pending -> done -> pending -> done -> done (6th flip ends on done)
    const statuses: Array<'done' | 'pending'> = ['pending', 'done', 'pending', 'done', 'pending', 'done'];
    let lastResult = null;
    for (let i = 0; i < statuses.length; i++) {
      lastResult = controller.recordTaskToggle({
        taskId: 'task-gym',
        occurrenceId: 'occ-1',
        taskTitle: 'gym',
        nextStatus: statuses[i],
        now: new Date(start + i * 2000),
        screen: 'home',
        state: baseState,
        tasks: [],
      });
    }

    expect(lastResult?.nag?.rule_id).toBe('D1_toggle_loop_lock');
    expect(lastResult?.requiresUnmark).toBe(true);
    expect(controller.isTaskLocked('task-gym', new Date(start + 11_000))).toBe(true);
  });

  it('prevents lower-priority poke nags from preempting in-flight task-due beats', () => {
    expect(getRulePriority('B1_task_due_unmarked')).toBeGreaterThan(getRulePriority('A1_poke_angry'));
    expect(shouldPreemptInFlightNag('B1_task_due_unmarked', 'A1_poke_flat', true)).toBe(false);
    expect(shouldPreemptInFlightNag('B1_task_due_unmarked', 'A1_poke_angry', true)).toBe(false);
    // Once pending beats finish, poke can show
    expect(shouldPreemptInFlightNag('B1_task_due_unmarked', 'A1_poke_flat', false)).toBe(true);
    // Higher-priority flip lock CAN preempt in-flight task-due beats
    expect(shouldPreemptInFlightNag('B1_task_due_unmarked', 'D1_toggle_loop_lock', true)).toBe(true);
  });

  it('reports fired beats, next beat time, and suppression reasons in inspectTaskDueStatuses', () => {
    const controller = new XSessionController({ randomFn: () => 0 });
    const tasks = [
      {
        id: 'task-study',
        title: 'study',
        scheduled_time: '10:02',
        scheduled_at: '2026-11-23T10:02:00Z',
        duration_min: 30,
        status: 'pending' as const,
      },
      {
        id: 'task-done',
        title: 'brush teeth',
        scheduled_time: '08:00',
        scheduled_at: '2026-11-23T08:00:00Z',
        status: 'done' as const,
      },
    ];

    // Fire Beat 1 at 10:02:05
    controller.evaluateDueTasks({
      now: new Date('2026-11-23T10:02:05Z'),
      screen: 'home',
      state: baseState,
      tasks,
    });

    const statuses = controller.inspectTaskDueStatuses({
      now: new Date('2026-11-23T10:02:35Z'),
      screen: 'home',
      state: baseState,
      tasks,
    });

    expect(statuses).toHaveLength(2);
    expect(statuses[0].firedBeats).toEqual(['Beat 1 (at_time)']);
    expect(statuses[0].nextBeatLabel).toBe('Check-in after work block');
    expect(statuses[0].suppressedReason).toBe('already shown for this reminder');
    expect(statuses[1].suppressedReason).toBe('task done');
  });
});
