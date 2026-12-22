import { createFileRoute, redirect, Outlet } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AdminError, AdminLoading } from "@/components/admin/admin-ui";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw redirect({ to: "/admin/login" });
    }
    const role = await supabase.rpc("is_admin");
    if (role.error || role.data !== true) {
      throw redirect({ to: "/admin/login" });
    }
    return { adminUser: data.user };
  },
  pendingComponent: AdminLoading,
  errorComponent: AdminError,
  component: Outlet,
});
