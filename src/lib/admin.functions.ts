import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  adminListInput,
  trackIdInput,
  trackSaveInput,
  reviewTrackInput,
  approveAllSubmissionsInput,
  profileInput,
} from "./admin-schema";

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { adminOverview } = await import("./admin.server");
    return adminOverview(context.supabase);
  });

export const getAdminTracks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => adminListInput.parse(d))
  .handler(async ({ context, data }) => {
    const { listAdminTracks } = await import("./admin.server");
    return listAdminTracks(context.supabase, data);
  });

export const getAdminTrackById = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => trackIdInput.parse(d))
  .handler(async ({ context, data }) => {
    const { getAdminTrack } = await import("./admin.server");
    return getAdminTrack(context.supabase, data.id);
  });

export const saveTrack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => trackSaveInput.parse(d))
  .handler(async ({ context, data }) => {
    const { saveAdminTrack } = await import("./admin.server");
    return saveAdminTrack(context.supabase, data, context.userId);
  });

export const deleteTrack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => trackIdInput.parse(d))
  .handler(async ({ context, data }) => {
    const { deleteAdminTrack } = await import("./admin.server");
    return deleteAdminTrack(context.supabase, data.id);
  });

export const reviewTrack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => reviewTrackInput.parse(d))
  .handler(async ({ context, data }) => {
    const { reviewAdminTrack } = await import("./admin.server");
    return reviewAdminTrack(context.supabase, context.userId, data);
  });

export const approveAllSubmissions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => approveAllSubmissionsInput.parse(d))
  .handler(async ({ context, data }) => {
    const { approveAllAdminSubmissions } = await import("./admin.server");
    return approveAllAdminSubmissions(context.supabase, context.userId, data.review_notes);
  });

export const getPendingSubmissionsCount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getPendingAdminSubmissionsCount } = await import("./admin.server");
    return getPendingAdminSubmissionsCount(context.supabase);
  });

export const getStorageUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getAdminStorageUsage } = await import("./admin.server");
    return getAdminStorageUsage(context.supabase);
  });

export const getProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getAdminProfile } = await import("./admin.server");
    return getAdminProfile(context.supabase, context.userId);
  });

export const saveProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => profileInput.parse(d))
  .handler(async ({ context, data }) => {
    const { saveAdminProfile } = await import("./admin.server");
    return saveAdminProfile(context.supabase, context.userId, data);
  });
