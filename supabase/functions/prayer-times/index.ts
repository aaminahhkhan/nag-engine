import { createClient } from 'jsr:@supabase/supabase-js@2';
import { validDate, addDay, aladhanDate, verifiedCache, verifiedProviderTimes, futurePreviewAllowed } from './timing.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: corsHeaders });
}

function roundCoord(val: number): number {
  return Math.sign(val)*Math.round((Math.abs(val)+Number.EPSILON)*100)/100||0;
}
async function fetchAladhanTimings(isoDate:string,lat:number,lng:number,method:number,school:number) {
  const params=new URLSearchParams({latitude:String(lat),longitude:String(lng),method:String(method),school:String(school)});
  const res=await fetch('https://api.aladhan.com/v1/timings/'+aladhanDate(isoDate)+'?'+params,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw new Error('Prayer time provider unavailable');
  const payload=await res.json();
  if(payload?.code!==200||!payload?.data)throw new Error('Invalid prayer time provider response');
  return payload.data;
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

  if (Object.hasOwn(body,'expected_owner') && body.expected_owner!==user.id) return jsonResponse({error:'Account changed'},409);

  const date = typeof body.date === 'string' ? body.date.trim() : '';
  if (!validDate(date)) {
    return jsonResponse({ error: 'date must be YYYY-MM-DD' }, 400);
  }

  const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Preview coordinates are explicit; normal reads use only the caller's saved location.
  const {data:profileRow,error:profileErr}=await adminClient.from('profiles').select('timezone,prayer_location').eq('user_id',user.id).single();
  if(profileErr||!profileRow?.timezone)return jsonResponse({error:'Profile timezone is not available'},400);
  const timezone=String(profileRow.timezone);
  if(Object.hasOwn(body,'expected_zone')&&body.expected_zone!==timezone)return jsonResponse({error:'Profile timezone changed'},409);
  if((Object.hasOwn(body,'future_preview')||Object.hasOwn(body,'phone_preview'))&&!futurePreviewAllowed(body,user.id,timezone,profileRow.prayer_location))return jsonResponse({error:'Future prayer preview needs the exact enabled saved location and calendar'},409);
  const fields=['lat','lng','method','school'];
  const preview=fields.some(key=>Object.hasOwn(body,key));
  const loc=preview?body:{method:1,school:1,...profileRow.prayer_location};
  if(!loc||fields.some(key=>typeof loc[key]!=='number'))return jsonResponse({error:'Complete prayer location is required'},400);
  const lat=loc.lat as number,lng=loc.lng as number,methodId=loc.method as number,schoolId=loc.school as number;
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||
     !Number.isInteger(methodId)||methodId<0||methodId>23||![0,1].includes(schoolId)){
    return jsonResponse({error:'Invalid coordinates or calculation settings'},400);
  }
  const latRounded=roundCoord(lat),lngRounded=roundCoord(lng);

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

  const cached=verifiedCache(cachedRow?.times,timezone);
  if (cached) {
    return jsonResponse({
      date,
      lat_rounded: latRounded,
      lng_rounded: lngRounded,
      method: methodId,
      school: schoolId,
      times: cached,
      cached: true,
    });
  }

  // 5. Cache miss -> fetch today (and next day's Fajr for Isha window end) from Aladhan API
  try {
    const [todayRaw,tomorrowRaw]=await Promise.all([
      fetchAladhanTimings(date,latRounded,lngRounded,methodId,schoolId),
      fetchAladhanTimings(addDay(date),latRounded,lngRounded,methodId,schoolId),
    ]);
    const times=verifiedProviderTimes(todayRaw,tomorrowRaw,date,timezone);
    if(!times)return jsonResponse({error:'Prayer times, dates or location timezone could not be verified against your profile timezone'},422);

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
      return jsonResponse({error:'Could not save verified prayer times for review'},503);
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
