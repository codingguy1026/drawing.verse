// In-memory post authority doubles only. The optional HTTP case uses a real isolated DME.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { PostMedia } from "../src/lib/dme/post-media.ts";
import { DrawingMedia } from "../src/lib/dme/sdk.ts";

function fixture(engine) {
  const owner = process.env.TEST_USER || "author";
  let principal = { id: owner, jwt: process.env.TEST_JWT || "test" };
  const jobs = new Map(),
    posts = new Map();
  const policy = {
    async principal() {
      return principal;
    },
    async mayWrite(user, universe) {
      return user === owner && universe === "members";
    },
    async authorizeSource() {
      return { holder: "Test", agreement: "local-only", license: "original FFmpeg sample" };
    },
    async pending(job) {
      return jobs.get(job);
    },
    async recordPending(entry) {
      jobs.set(entry.job, entry);
    },
    async attachIfWritable(post, entry) {
      if (!["p1", "p2"].includes(post) || entry.owner !== owner) return false;
      posts.set(post, { media: entry.media, universe: entry.universe, review: "pending" });
      return true;
    },
    async readableAttachment(post, user) {
      return user === owner ? posts.get(post) : null;
    },
    async reportIfReadable(post, user) {
      const ref = await this.readableAttachment(post, user);
      if (!ref) return false;
      ref.review = "reported";
      return true;
    },
    async detachIfEditable(post, user) {
      return user === owner && posts.delete(post);
    },
  };
  return {
    api: new PostMedia(engine, policy),
    posts,
    jobs,
    login(v) {
      principal = v;
    },
  };
}
test("No anonymous upload, wrong universe, oversize, foreign job, or anonymous playback", async () => {
  const { api, login } = fixture({});
  await assert.rejects(api.submit("private", {}), /denied/);
  await assert.rejects(api.submit("members", { size: 64 * 1024 * 1024 + 1 }), /size/);
  await assert.rejects(api.cancel("foreign"), /denied/);
  login(null);
  await assert.rejects(api.submit("members", {}), /denied/);
  await assert.rejects(api.playback("p1"), /denied/);
});
test("Failed, cancelled and incomplete jobs cannot attach", async () => {
  for (const state of ["FAILED", "CANCELLED", "RUNNING", "QUEUED"]) {
    const { api, jobs } = fixture({ processingStatus: async () => ({ state, media_id: "m" }) });
    jobs.set("j", {
      owner: process.env.TEST_USER || "author",
      universe: "members",
      media: "m",
      job: "j",
    });
    await assert.rejects(api.attach("p1", "j"), /denied/);
  }
});
test(
  "Private upload, permissions, playback, moderation and reference lifetime over HTTP",
  { skip: process.env.VERSE_DME_CHECK !== "1" },
  async () => {
    const origin = "http://127.0.0.1:8051";
    const sdk = new DrawingMedia(origin, {
      service: "verse",
      token: async () => process.env.DME_VERSE_TOKEN,
    });
    const { api, posts, jobs, login } = fixture(sdk.video);
    const dir = await mkdtemp(join(tmpdir(), "verse-fixture-"));
    try {
      const path = join(dir, "source.mp4");
      execFileSync("ffmpeg", [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "testsrc2=duration=2:rate=24:size=240x320",
        "-c:v",
        "libx264",
        "-metadata",
        "comment=" + randomUUID(),
        path,
      ]);
      const file = new File([await readFile(path)], "source.mp4", { type: "video/mp4" });
      const job = await api.submit("members", file);
      await assert.rejects(api.submit("members", file), { status: 409 });
      let state;
      for (let n = 0; n < 120; n++) {
        state = await api.status(job);
        if (["COMPLETED", "FAILED"].includes(state.state)) break;
        await delay(150);
      }
      assert.equal(state.state, "COMPLETED");
      const media = await api.attach("p1", job);
      assert.equal(await api.attach("p2", job), media);
      await assert.rejects(api.playback("p1"), /denied/);
      for (const p of posts.values()) p.review = "approved";
      const grant = await api.playback("p1");
      assert.equal(grant.format, "mp4");
      assert.equal((await fetch(grant.manifest, { headers: { Range: "bytes=0-63" } })).status, 206);
      assert.equal((await fetch(grant.poster)).status, 200);
      assert.equal((await fetch(origin + "/api/v1/videos/" + media)).status, 404);
      const direct = new DrawingMedia(origin, {
        service: "verse",
        token: async () => process.env.TEST_JWT,
      });
      await assert.rejects(direct.video.authorize(media), { status: 404 });
      assert.ok(!JSON.stringify([...jobs.values(), ...posts.values()]).includes("ticket="));
      await api.report("p1");
      await assert.rejects(api.playback("p1"), /denied/);
      await api.detach("p1");
      assert.equal((await api.playback("p2")).format, "mp4");
      login({ id: "stranger", jwt: "not-used" });
      await assert.rejects(api.playback("p2"), /denied/);
      await assert.rejects(api.detach("p2"), /denied/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
);
