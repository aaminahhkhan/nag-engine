import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { EventQueue, EventType, QueuedEvent } from '@foundation/core';
import { supabase } from './supabase';

async function sendEventToSupabase(event: QueuedEvent): Promise<{ logged: boolean }> {
  if (!supabase) {
    throw new Error('Supabase client is not initialized');
  }

  const { data, error } = await supabase.rpc('log_event', {
    p_client_event_id: event.client_event_id,
    p_type: event.type,
    p_payload: event.payload,
    p_screen: event.screen,
    p_occurred_at: event.occurred_at,
  });

  if (error) {
    throw error;
  }

  return { logged: data?.logged ?? true };
}

export const eventQueue = new EventQueue({
  storage: AsyncStorage,
  storageKey: '@lifequest/event_queue',
  sender: sendEventToSupabase,
});

export async function logEvent(
  type: EventType,
  payload: Record<string, unknown> = {},
  screen = 'home'
): Promise<QueuedEvent> {
  const client_event_id = Crypto.randomUUID();
  const occurred_at = new Date().toISOString();

  const queued = await eventQueue.enqueue({
    client_event_id,
    type,
    payload,
    screen,
    occurred_at,
  });

  // Attempt non-blocking flush
  eventQueue.flush().catch(() => {
    // Retained in queue for next flush attempt
  });

  return queued;
}

export async function flushEventQueue() {
  return await eventQueue.flush();
}
