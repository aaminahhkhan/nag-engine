import { createClient } from 'jsr:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  const adminClient = createClient(supabaseUrl, supabaseServiceKey);
  const { error } = await adminClient.auth.admin.deleteUser(user.id);
  if (error) {
    console.error('Account deletion failed:', error.message);
    return Response.json({ error: 'Unable to delete account' }, { status: 500 });
  }

  return Response.json({ deleted: true });
});
