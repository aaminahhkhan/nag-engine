import { useState } from 'react';
import { Text } from 'react-native';
import type { HomeTaskItem } from '@foundation/core';
import { useProjectCards } from '../lib/useProjectCards';
import AddTaskModal from './AddTaskModal';
import AgendaScreen from './AgendaScreen';
import PhoneFrame from './PhoneFrame';

const today = '2026-12-10';
const tomorrow = '2026-12-11';
const now = new Date('2026-12-10T11:00:00');
const initialTasks: HomeTaskItem[] = [
  {
    id: 'study', task_id: 'study', title: 'Review lecture notes and outline the remaining practice questions',
    kind: 'one_off', occurrence_date: today, status: 'pending', effort: 2, important: true,
    schedule_time: '09:00', scheduled_at: '2026-12-10T09:00:00', duration_min: 25,
    xp_awarded: 0, coins_awarded: 0,
  },
  {
    id: 'journal', task_id: 'journal', title: 'Write a journal entry', kind: 'routine',
    occurrence_date: today, status: 'done', effort: 1, important: false, xp_awarded: 10, coins_awarded: 1,
  },
  {
    id: 'walk', task_id: 'walk', title: 'Go for a walk', kind: 'routine', occurrence_date: today,
    status: 'skipped', effort: 1, important: false, xp_awarded: 0, coins_awarded: 0,
  },
  {
    id: 'library', task_id: 'library', title: 'Return library books', kind: 'one_off',
    occurrence_date: tomorrow, status: 'pending', effort: 1, important: false, schedule_time: '14:00',
    xp_awarded: 0, coins_awarded: 0,
  },
];

// Uses only in-memory tasks and an isolated offline project-card key.
export default function AgendaPreviewHarness() {
  const [tasks, setTasks] = useState(initialTasks);
  const [editor, setEditor] = useState<HomeTaskItem | 'new' | null>(null);
  const [onAgenda, setOnAgenda] = useState(true);
  const projects = useProjectCards('offline-agenda-preview');
  const editedTask = editor === 'new' ? null : editor;

  return (
    <PhoneFrame>
      {onAgenda ? (
        <AgendaScreen todayDate={today} now={now} restPreference={0}
          occurrences={tasks.filter(task => task.occurrence_date === today)}
          upcomingOccurrences={tasks.filter(task => task.occurrence_date === tomorrow)}
          projects={projects} userState={null} loading={false} busy={false} error={null} bubbles={[]}
          isTaskLocked={() => false} getTaskLockRemainingMs={() => 0}
          onBackHome={() => setOnAgenda(false)} onOpenCards={() => setOnAgenda(false)}
          onClearError={() => {}} onRefresh={() => setTasks(initialTasks)}
          onPokeX={() => {}} onDismissBubbles={() => {}}
          onOpenAddTask={() => setEditor('new')} onEditTask={setEditor}
          onDeleteTask={taskId => setTasks(current => current.filter(task => task.task_id !== taskId))}
          onToggleTask={task => setTasks(current => current.map(item => item.id === task.id
            ? { ...item, status: item.status === 'done' ? 'pending' : 'done' } : item))}
          onPreviewMove={(task, onResult) => onResult(`Move selected for ${task.title}.`)}
        />
      ) : <Text accessibilityRole="button" onPress={() => setOnAgenda(true)}>Return to Agenda</Text>}
      <AddTaskModal key={editedTask?.id ?? 'new'} task={editedTask} visible={editor !== null}
        busy={false} error={null} onClose={() => setEditor(null)}
        onSubmit={async input => {
          const id = editedTask?.id ?? String(Date.now());
          const saved: HomeTaskItem = {
            id, task_id: id, occurrence_date: today, status: 'pending', xp_awarded: 0, coins_awarded: 0,
            ...editedTask,
            title: input.title, effort: input.effort, kind: input.kind, important: input.important,
            schedule_time: input.scheduleTime, duration_min: input.durationMinutes,
          };
          setTasks(current => [...current.filter(task => task.id !== id), saved]);
          return true;
        }}
      />
    </PhoneFrame>
  );
}
