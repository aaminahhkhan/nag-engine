import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_METHOD = 1; // University of Islamic Sciences, Karachi
const DEFAULT_SCHOOL = 1; // Hanafi

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: corsHeaders });
}

function roundCoord(val: number): number {
  return Math.round(val * 100) / 100;
}

function cleanTime(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const match = raw.trim().match(/^(\d{2}:\d{2})/);
  return match ? match[1] : null;
}

function toAladhanDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d}-${m}-${y}`;
}

function addOneDay(isoDate: string): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}

async function fetchAladhanTimings(
  isoDate: string,
  lat: number,
  lng: number,
  method: number,
  school: number
): Promise<Record<string, string>> {
  const url =
    `https://api.aladhan.com/v1/timings/${toAladhanDate(isoDate)}` +
    `?latitude=${encodeURIComponent(lat)}` +
    `&longitude=${encodeURIComponent(lng)}` +
    `&method=${encodeURIComponent(method)}` +
    `&school=${encodeURIComponent(school)}`;

  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Aladhan API returned HTTP ${res.status}`);
  }
  const payload = await res.json();
  const timings = payload?.data?.timings;
  if (!timings || typeof timings !== 'object') {
    throw new Error('Aladhan API returned unexpected timings payload');
  }
  return timings as Record<string, string>;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    console.error('Missing required Supabase environment variables for prayer-times');
    return jsonResponse({ error: 'Server configuration error' }, 500);
  }

  // 1. Verify caller JWT
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonResponse({ error: 'Authentication required' }, 401);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser();

  if (userError || !user) {
    return jsonResponse({ error: 'Authentication required' }, 401);
  }

  // 2. Parse request body
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const date = typeof body.date === 'string' ? body.date.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return jsonResponse({ error: 'date must be YYYY-MM-DD' }, 400);
  }

  const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 3. Resolve location/method/school from body or caller's profile
  let lat = typeof body.lat === 'number' ? body.lat : Number.NaN;
  let lng = typeof body.lng === 'number' ? body.lng : Number.NaN;
  let method = typeof body.method === 'number' ? body.method : Number.NaN;
  let school = typeof body.school === 'number' ? body.school : Number.NaN;

  if (Number.isNaN(lat) || Number.isNaN(lng) || Number.isNaN(method) || Number.isNaN(school)) {
    const { data: profileRow, error: profileErr } = await adminClient
      .from('profiles')
      .select('prayer_location')
      .eq('user_id', user.id)
      .single();

    if (profileErr || !profileRow?.prayer_location) {
      return jsonResponse({ error: 'Prayer location is not configured on profile' }, 400);
    }

    const loc = profileRow.prayer_location as Record<string, unknown>;
    if (Number.isNaN(lat)) lat = Number(loc.lat);
    if (Number.isNaN(lng)) lng = Number(loc.lng);
    if (Number.isNaN(method)) method = loc.method !== undefined ? Number(loc.method) : DEFAULT_METHOD;
    if (Number.isNaN(school)) school = loc.school !== undefined ? Number(loc.school) : DEFAULT_SCHOOL;
  }

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return jsonResponse({ error: 'Invalid latitude or longitude' }, 400);
  }

  const latRounded = roundCoord(lat);
  const lngRounded = roundCoord(lng);
  const methodId = Number.isInteger(method) ? method : DEFAULT_METHOD;
  const schoolId = school === 0 || school === 1 ? school : DEFAULT_SCHOOL;

  // 4. Check shared prayer_times_cache first
  const { data: cachedRow } = await adminClient
    .from('prayer_times_cache')
    .select('times')
    .eq('occurrence_date', date)
    .eq('lat_rounded', latRounded)
    .eq('lng_rounded', lngRounded)
    .eq('method_id', methodId)
    .eq('school', schoolId)
    .maybeSingle();

  if (cachedRow?.times) {
    return jsonResponse({
      date,
      lat_rounded: latRounded,
      lng_rounded: lngRounded,
      method: methodId,
      school: schoolId,
      times: cachedRow.times,
      cached: true,
    });
  }

  // 5. Cache miss -> fetch today (and next day's Fajr for Isha window end) from Aladhan API
  try {
    const [todayRaw, tomorrowRaw] = await Promise.all([
      fetchAladhanTimings(date, latRounded, lngRounded, methodId, schoolId),
      fetchAladhanTimings(addOneDay(date), latRounded, lngRounded, methodId, schoolId).catch(() => null),
    ]);

    const Fajr = cleanTime(todayRaw.Fajr);
    const Dhuhr = cleanTime(todayRaw.Dhuhr);
    const Asr = cleanTime(todayRaw.Asr);
    const Maghrib = cleanTime(todayRaw.Maghrib);
    const Isha = cleanTime(todayRaw.Isha);
    const NextFajr = tomorrowRaw ? cleanTime(tomorrowRaw.Fajr) : Fajr;

    if (!Fajr || !Dhuhr || !Asr || !Maghrib || !Isha) {
      return jsonResponse({ error: 'Incomplete prayer times from Aladhan API' }, 502);
    }

    const times = { Fajr, Dhuhr, Asr, Maghrib, Isha, NextFajr };

    // Write to shared cache via service_role
    const { error: upsertErr } = await adminClient.from('prayer_times_cache').upsert(
      {
        occurrence_date: date,
        lat_rounded: latRounded,
        lng_rounded: lngRounded,
        method_id: methodId,
        school: schoolId,
        times,
      },
      { onConflict: 'occurrence_date,lat_rounded,lng_rounded,method_id,school' }
    );

    if (upsertErr) {
      console.error('Failed to cache prayer times:', upsertErr.message);
    }

    return jsonResponse({
      date,
      lat_rounded: latRounded,
      lng_rounded: lngRounded,
      method: methodId,
      school: schoolId,
      times,
      cached: false,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch prayer times';
    console.error('Aladhan fetch error:', message);
    return jsonResponse({ error: message }, 502);
  }
});
