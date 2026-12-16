import "server-only";
import { createRequestSupabase } from "../supabase/request";
import { PostMedia, type PostAuthority } from "./post-media";
import { DrawingMedia } from "./sdk";

// Intentionally not bound to a public route until the post store can implement atomic ACL and review checks.
export function createPostMedia(store: Omit<PostAuthority, "principal">) {
  const origin = process.env.DME_ORIGIN,
    token = process.env.DME_VERSE_TOKEN;
  if (!origin || !token) throw new Error("post_media_unconfigured");
  const service = new DrawingMedia(origin, { service: "verse", token: async () => token });
  const auth: PostAuthority = Object.create(store);
  auth.principal = async () => {
    const client = await createRequestSupabase();
    const {
      data: { session },
    } = await client.auth.getSession();
    if (!session?.access_token) return null;
    const {
      data: { user },
      error,
    } = await client.auth.getUser(session.access_token);
    if (error || !user || user.is_anonymous) return null;
    return { id: user.id, jwt: session.access_token };
  };
  return new PostMedia(service.video, auth);
}
