import { useEffect, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { AppShell } from "./AppShell";
import { AdminGate } from "./AdminGate";
import { CuentaLista } from "./SyncPanel";
import { initCloudSync } from "@/lib/cloudSync";
import { supabase } from "@/integrations/supabase/client";

export default function BodegaShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  useEffect(() => {
    const detener = initCloudSync();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (!["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) return;
      void router.invalidate();
      if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
    });
    return () => {
      data.subscription.unsubscribe();
      detener?.();
    };
  }, [router, queryClient]);
  return (
    <AppShell>
      <AdminGate>
        <CuentaLista>{children}</CuentaLista>
      </AdminGate>
    </AppShell>
  );
}
