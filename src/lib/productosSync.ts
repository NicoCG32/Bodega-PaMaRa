import { supabase } from "@/integrations/supabase/client";

/** Access check shared by the management gate and account settings. */
export async function esAdmin(): Promise<boolean> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return false;
  const { data } = await supabase.rpc("has_role", { _user_id: u.user.id, _role: "admin" });
  return data === true;
}
