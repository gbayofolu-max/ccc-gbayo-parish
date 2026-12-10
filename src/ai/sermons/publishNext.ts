import { supabaseAdmin } from "@/lib/supabase/server";

export interface PublishResult {
  published: boolean;
  reason?: string;
  postId?: number;
  title?: string;
}

interface DatabasePublishResult {
  published: boolean;
  reason: string;
  post_id: number | null;
  post_title: string | null;
}

export async function publishNextQueuedPost(): Promise<PublishResult> {
  const { data, error } = await supabaseAdmin.rpc(
    "publish_next_queued_sermon_post"
  );

  if (error) {
    console.error("Database sermon publishing failed:", error.message);

    return {
      published: false,
      reason: `Database publishing failed: ${error.message}`,
    };
  }

  const result = (Array.isArray(data) ? data[0] : data) as
    | DatabasePublishResult
    | null;

  if (!result) {
    return {
      published: false,
      reason: "The database returned no publishing result.",
    };
  }

  return {
    published: result.published,
    reason: result.reason,
    ...(result.post_id !== null ? { postId: result.post_id } : {}),
    ...(result.post_title ? { title: result.post_title } : {}),
  };
}
