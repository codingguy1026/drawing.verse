import type { DrawingVideo, VideoJob } from "./sdk";

export type Principal = { id: string; jwt: string };
export type Pending = { job: string; media: string; owner: string; universe: string };
type Attachment = {
  media: string;
  universe: string;
  review: "pending" | "approved" | "reported" | "blocked";
};
type Proof = { holder: string; agreement: string; license: string };

// Every implementation must use the live post and membership policy. A missing record denies access.
// The durable attach/detach operations belong in the same transaction as the corresponding post change.
export interface PostAuthority {
  principal(): Promise<Principal | null>;
  mayWrite(user: string, universe: string): Promise<boolean>;
  authorizeSource(user: string, universe: string, file: File): Promise<Proof | null>;
  recordPending(entry: Pending): Promise<void>;
  pending(job: string): Promise<Pending | null>;
  attachIfWritable(post: string, entry: Pending): Promise<boolean>;
  readableAttachment(post: string, user: string): Promise<Attachment | null>;
  reportIfReadable(post: string, user: string): Promise<boolean>;
  detachIfEditable(post: string, user: string): Promise<boolean>;
}
type Engine = Pick<DrawingVideo, "upload" | "processingStatus" | "metadata" | "authorize" | "cancel">;
function requireAccess(value: unknown): asserts value {
  if (!value) throw new Error("post_media_denied");
}
export class PostMedia {
  private readonly engine: Engine;
  private readonly posts: PostAuthority;
  constructor(engine: Engine, posts: PostAuthority) {
    this.engine = engine;
    this.posts = posts;
  }
  private async user() {
    const principal = await this.posts.principal();
    requireAccess(principal?.id && principal.jwt);
    return principal;
  }
  async submit(universe: string, file: File, signal?: AbortSignal) {
    const actor = await this.user();
    requireAccess(await this.posts.mayWrite(actor.id, universe));
    if (!file.size || file.size > 64 * 1024 * 1024) throw new Error("video_size");
    const proof = await this.posts.authorizeSource(actor.id, universe, file);
    requireAccess(proof);
    const body = new FormData();
    body.set("metadata", JSON.stringify({ title: "Post attachment", channel: universe }));
    body.set(
      "rights",
      JSON.stringify({
        holder: proof.holder,
        agreement_ref: proof.agreement,
        license: proof.license,
        source: "Drawing Verse post",
        status: "verified",
        visibility: "owner",
        services: ["verse"],
        territory: "WORLD",
        stream: true,
        download: false,
      }),
    );
    body.set("file", file);
    const task = await this.engine.upload(body, actor.jwt, signal);
    const entry = { job: task.id, media: task.media_id, owner: actor.id, universe };
    try {
      signal?.throwIfAborted();
      await this.posts.recordPending(entry);
    } catch (error) {
      await this.engine.cancel(task.id).catch(() => {});
      throw error;
    }
    return task.id;
  }
  private async owned(job: string) {
    const actor = await this.user();
    const pending = await this.posts.pending(job);
    requireAccess(pending && pending.owner === actor.id && pending.job === job);
    return pending;
  }
  async status(job: string): Promise<Pick<VideoJob, "state" | "progress" | "stage" | "error_code">> {
    const entry = await this.owned(job);
    const task = await this.engine.processingStatus(job);
    requireAccess(task.media_id === entry.media);
    const { state, progress, stage, error_code } = task;
    return { state, progress, stage, error_code };
  }
  async cancel(job: string) {
    await this.owned(job);
    return (await this.engine.cancel(job)).state;
  }
  private async verify(media: string, universe: string) {
    const meta = await this.engine.metadata(media);
    requireAccess(
      meta.source_service === "verse" &&
        meta.channel === universe &&
        meta.rights.visibility === "owner" &&
        meta.duration <= 180 &&
        meta.levels.every((l) => l.quality <= 720),
    );
  }
  async attach(post: string, job: string) {
    const entry = await this.owned(job);
    requireAccess(await this.posts.mayWrite(entry.owner, entry.universe));
    const task = await this.engine.processingStatus(job);
    requireAccess(task.state === "COMPLETED" && task.media_id === entry.media);
    await this.verify(entry.media, entry.universe);
    requireAccess(await this.posts.attachIfWritable(post, entry));
    return entry.media;
  }
  async playback(post: string, quality: "auto" | number = "auto", signal?: AbortSignal) {
    const actor = await this.user();
    const ref = await this.posts.readableAttachment(post, actor.id);
    requireAccess(ref?.review === "approved");
    await this.verify(ref.media, ref.universe);
    const grant = await this.engine.authorize(ref.media, quality, signal);
    // Do not deliver a freshly issued ticket if access changed during DME authorization.
    const current = await this.posts.readableAttachment(post, actor.id);
    requireAccess(
      current?.media === ref.media && current.universe === ref.universe && current.review === "approved",
    );
    return grant;
  }
  async report(post: string) {
    requireAccess(await this.posts.reportIfReadable(post, (await this.user()).id));
  }
  async detach(post: string) {
    // Never delete a DME asset. Other posts may still reference the same stable media ID.
    requireAccess(await this.posts.detachIfEditable(post, (await this.user()).id));
  }
}
