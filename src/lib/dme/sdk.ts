// Drawing Media SDK. No framework, storage, UI or administrator credentials.
export type Service = "music" | "tv" | "verse" | "games";
export type AudioQuality = "standard" | "high";
export type ProcessingState = "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
export type TokenSource = () => Promise<string | null>;
type Options = { service: Service; token?: TokenSource; timeoutMs?: number };
type Params = { limit?: number; offset?: number; signal?: AbortSignal };
export type Variant = {
  profile: AudioQuality;
  codec: "aac";
  mime: "audio/mp4";
  duration: number;
  target_bitrate: number;
  bitrate: number;
  sample_rate: number;
  channels: number;
  size: number;
  sha256: string;
};
export type Ticket = { url: string; expiresAt: number; variant: Variant };
export type Catalog = { items: unknown[]; total: number; offset: number };
export type MediaAdapter<T> = {
  fromMedia(item: unknown, origin: string): T | null;
};

export type VideoLevel = {
  width: number;
  height: number;
  quality: number;
  bitrate: number;
  target_bitrate: number;
  codec: string;
  audio_codec: string | null;
  duration: number;
  fps: number;
};
export type VideoTicket = {
  manifest: string;
  format: "hls" | "mp4";
  expiresAt: number;
  levels: VideoLevel[];
  poster: string;
  captions: { language: string; label: string; webvtt: string }[];
  previews: { time: number; url: string }[];
};
export type VideoRecord = {
  id: string;
  title: string;
  channel: string;
  audio_id: string | null;
  duration: number;
  source_service: Service;
  video: Record<string, unknown>;
  levels: VideoLevel[];
  rights: { visibility: "public" | "private" | "owner"; stream: boolean };
};
export type VideoJob = {
  id: string;
  media_id: string;
  state: ProcessingState;
  progress: number;
  stage: string | null;
  quality: number | null;
  percent: number | null;
  error_code: string | null;
};
export interface VideoProvider {
  authorize(id: string, quality: "auto" | number, signal?: AbortSignal): Promise<VideoTicket>;
}
type WriteOptions = { method: "POST"; body?: FormData; userToken?: string };
type Transport = (
  path: string,
  signal?: AbortSignal,
  blob?: boolean,
  write?: WriteOptions,
) => Promise<unknown>;
export class MediaError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(`DME ${code}`);
    this.name = "MediaError";
    this.status = status;
    this.code = code;
  }
}
export function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function invalid(): never {
  throw new MediaError(502, "invalid_response");
}
function root(id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new MediaError(400, "invalid_media_id");
  return `/api/v1/media/${id}`;
}
function isVariant(v: unknown): v is Variant {
  return (
    record(v) &&
    (v.profile === "standard" || v.profile === "high") &&
    v.codec === "aac" &&
    v.mime === "audio/mp4" &&
    typeof v.sha256 === "string" &&
    /^[a-f0-9]{64}$/.test(v.sha256) &&
    [v.duration, v.target_bitrate, v.bitrate, v.sample_rate, v.channels, v.size].every(
      (n) => typeof n === "number" && Number.isFinite(n) && n > 0,
    )
  );
}

export class DrawingMedia {
  readonly origin: string;
  readonly video: DrawingVideo;
  private readonly options: Options;
  constructor(raw: string, options: Options) {
    const url = new URL(raw);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      throw new MediaError(400, "invalid_origin");
    this.origin = url.origin;
    this.options = options;
    this.video = new DrawingVideo(this.origin, this.read.bind(this));
  }

  private async read(
    path: string,
    signal?: AbortSignal,
    blob = false,
    write?: WriteOptions,
  ): Promise<unknown> {
    const url = new URL(path, this.origin);
    if (url.origin !== this.origin || !url.pathname.startsWith("/api/v1/"))
      throw new MediaError(400, "invalid_path");
    const timeout = AbortSignal.timeout(this.options.timeoutMs ?? (write?.body ? 900000 : 10000));
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const headers: Record<string, string> = {};
    // Anonymous Music is also compatible with v1's simple CORS requests.
    let token: string | null | undefined;
    try {
      token = await this.options.token?.();
    } catch {
      throw new MediaError(401, "session_unavailable");
    }
    if (token || this.options.service !== "music") headers["X-DME-Service"] = this.options.service;
    if (token) headers.Authorization = `Bearer ${token}`;
    if (write?.userToken) headers["X-DME-User"] = write.userToken;
    let response: Response;
    try {
      response = await fetch(url, {
        signal: combined,
        method: write?.method ?? "GET",
        body: write?.body,
        headers,
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
      });
    } catch {
      if (signal?.aborted) throw signal.reason;
      throw new MediaError(0, timeout.aborted ? "timeout" : "network");
    }
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      const code = record(result) && record(result.error) ? result.error.code : undefined;
      throw new MediaError(
        response.status,
        typeof code === "string" && /^[a-z_]{1,50}$/.test(code) ? code : "request_failed",
      );
    }
    if (blob) {
      if (response.headers.get("content-type") !== "image/webp") invalid();
      return response.blob();
    }
    return response.json().catch(invalid);
  }

  async catalog({ limit = 100, offset = 0, signal }: Params = {}, query = ""): Promise<Catalog> {
    const args = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    const q = query.trim();
    if (q) args.set("q", q);
    const page = await this.read(`/api/v1/${q ? "catalog/search" : "media"}?${args}`, signal);
    if (
      !record(page) ||
      !Array.isArray(page.items) ||
      page.items.length > limit ||
      typeof page.total !== "number" ||
      !Number.isSafeInteger(page.total) ||
      page.total < 0 ||
      page.offset !== offset ||
      (!page.items.length && offset < page.total)
    )
      invalid();
    return { items: page.items, total: page.total, offset };
  }
  search(query: string, options: Params = {}) {
    return this.catalog(options, query);
  }

  async snapshot<T>(adapter: MediaAdapter<T>, query = "", signal?: AbortSignal) {
    const rows: T[] = [];
    let offset = 0;
    for (;;) {
      const page = await this.catalog({ offset, signal }, query);
      if (page.total > 1000 || page.items.length + offset > 1000)
        throw new MediaError(413, "catalog_limit");
      for (const item of page.items) {
        const value = adapter.fromMedia(item, this.origin);
        if (value !== null) rows.push(value);
      }
      offset += page.items.length;
      if (offset >= page.total) return rows;
    }
  }
  async metadata(id: string, signal?: AbortSignal) {
    const data = await this.read(root(id), signal);
    if (!record(data) || data.id !== id) invalid();
    return data;
  }
  async processingStatus(id: string, signal?: AbortSignal): Promise<ProcessingState> {
    const { processing_status: s } = await this.metadata(id, signal);
    if (s !== "COMPLETED" && s !== "QUEUED" && s !== "RUNNING" && s !== "CANCELLED" && s !== "FAILED")
      invalid();
    return s;
  }
  async jobStatus(jobId: string, signal?: AbortSignal) {
    if (!/^[a-f0-9]{32}$/.test(jobId)) throw new MediaError(400, "invalid_job_id");
    const data = await this.read(`/api/v1/admin/jobs/${jobId}`, signal);
    if (
      !record(data) ||
      data.id !== jobId ||
      typeof data.progress !== "number" ||
      typeof data.state !== "string" ||
      !["COMPLETED", "QUEUED", "RUNNING", "CANCELLED", "FAILED"].includes(data.state)
    )
      invalid();
    return { state: data.state as ProcessingState, progress: data.progress };
  }
  async variants(id: string, signal?: AbortSignal): Promise<Variant[]> {
    const data = await this.read(`${root(id)}/variants`, signal);
    if (!Array.isArray(data) || !data.every(isVariant)) invalid();
    return data;
  }
  async waveform(id: string, signal?: AbortSignal): Promise<number[]> {
    const peaks = await this.read(`${root(id)}/waveform`, signal);
    if (
      !Array.isArray(peaks) ||
      peaks.length !== 160 ||
      !peaks.every((n) => Number.isInteger(n) && n >= 0 && n <= 100)
    )
      invalid();
    return peaks;
  }
  async cover(id: string, signal?: AbortSignal): Promise<Blob> {
    return (await this.read(`${root(id)}/cover`, signal, true)) as Blob;
  }
  async authorize(
    id: string,
    quality: AudioQuality = "standard",
    signal?: AbortSignal,
  ): Promise<Ticket> {
    if (quality !== "standard" && quality !== "high") throw new MediaError(400, "invalid_quality");
    const path = root(id);
    const grant = await this.read(`${path}/playback?profile=${quality}`, signal);
    if (
      !record(grant) ||
      typeof grant.url !== "string" ||
      typeof grant.expires_at !== "string" ||
      !isVariant(grant.variant) ||
      grant.variant.profile !== quality ||
      !record(grant.rights) ||
      grant.rights.stream !== true ||
      grant.rights.territory !== "WORLD"
    )
      invalid();
    const prefix = `${path}/stream/${quality}?ticket=`;
    if (
      !grant.url.startsWith(prefix) ||
      !/^[A-Za-z0-9_-]{1,1024}\.[a-f0-9]{64}$/.test(grant.url.slice(prefix.length))
    )
      invalid();
    const expiresAt = Date.parse(grant.expires_at);
    if (!(expiresAt > Date.now())) throw new MediaError(403, "expired");
    return { url: this.origin + grant.url, expiresAt, variant: grant.variant };
  }
}

const idPattern = /^[a-f0-9]{32}$/;
function videoPath(id: string) {
  if (!idPattern.test(id)) throw new MediaError(400, "invalid_media_id");
  return "/api/v1/videos/" + id;
}
function levels(value: unknown): VideoLevel[] {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > 6 ||
    !value.every(
      (v) =>
        record(v) &&
        v.codec === "h264" &&
        (v.audio_codec === "aac" || v.audio_codec === null) &&
        [v.quality, v.width, v.height, v.bitrate, v.target_bitrate, v.duration, v.fps].every(
          (x) => typeof x === "number" && Number.isFinite(x) && x > 0,
        ) &&
        v.quality === Math.min(Number(v.width), Number(v.height)),
    )
  )
    invalid();
  return value;
}
function videoRecord(data: unknown): VideoRecord {
  if (
    !record(data) ||
    typeof data.id !== "string" ||
    !idPattern.test(data.id) ||
    data.media_type !== "video" ||
    data.processing_status !== "COMPLETED" ||
    typeof data.title !== "string" ||
    typeof data.channel !== "string" ||
    typeof data.duration !== "number" ||
    !(data.duration > 0) ||
    !record(data.video) ||
    !record(data.rights) ||
    data.rights.stream !== true ||
    data.rights.territory !== "WORLD"
  )
    invalid();
  levels(data.levels);
  return data as VideoRecord;
}
function videoJob(data: unknown, id?: string): VideoJob {
  if (
    !record(data) ||
    typeof data.id !== "string" ||
    !idPattern.test(data.id) ||
    (id && data.id !== id) ||
    typeof data.media_id !== "string" ||
    !idPattern.test(data.media_id) ||
    !["QUEUED", "RUNNING", "CANCELLED", "COMPLETED", "FAILED"].includes(String(data.state)) ||
    typeof data.progress !== "number" ||
    data.progress < 0 ||
    data.progress > 100
  )
    invalid();
  return data as VideoJob;
}
export class DrawingVideo implements VideoProvider {
  private readonly origin: string;
  private readonly read: Transport;
  constructor(origin: string, read: Transport) {
    this.origin = origin;
    this.read = read;
  }
  async catalog(
    { limit = 30, offset = 0, channel, signal }: Params & { channel?: string } = {},
    query = "",
  ) {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (query.trim()) params.set("q", query.trim());
    if (channel) params.set("channel", channel);
    const page = await this.read("/api/v1/videos?" + params, signal);
    if (
      !record(page) ||
      !Array.isArray(page.items) ||
      page.items.length > limit ||
      page.offset !== offset ||
      typeof page.total !== "number" ||
      !Number.isSafeInteger(page.total) ||
      page.total < 0
    )
      invalid();
    return { items: page.items.map(videoRecord), total: page.total, offset };
  }
  search(query: string, params?: Params & { channel?: string }) {
    return this.catalog(params, query);
  }
  async metadata(id: string, signal?: AbortSignal) {
    const item = videoRecord(await this.read(videoPath(id), signal));
    if (item.id !== id) invalid();
    return item;
  }
  async profiles(id: string, signal?: AbortSignal) {
    return (await this.metadata(id, signal)).levels;
  }
  // Called by a trusted service after its own authorization checks. No token persistence.
  async publisher(channel: string, userToken: string, signal?: AbortSignal) {
    const data = await this.read(
      "/api/v1/video-publisher?" + new URLSearchParams({ channel }),
      signal,
      false,
      { method: "POST", userToken },
    );
    if (
      !record(data) ||
      data.channel !== channel ||
      typeof data.expires !== "number" ||
      !(data.expires * 1000 > Date.now())
    )
      invalid();
    return data.expires;
  }
  async upload(body: FormData, userToken?: string, signal?: AbortSignal) {
    return videoJob(
      await this.read("/api/v1/videos", signal, false, { method: "POST", body, userToken }),
    );
  }
  private async job(id: string, cancel: boolean, signal?: AbortSignal) {
    if (!idPattern.test(id)) throw new MediaError(400, "invalid_job_id");
    return videoJob(
      await this.read(
        "/api/v1/video-jobs/" + id + (cancel ? "/cancel" : ""),
        signal,
        false,
        cancel ? { method: "POST" } : undefined,
      ),
      id,
    );
  }
  processingStatus(id: string, signal?: AbortSignal) {
    return this.job(id, false, signal);
  }
  cancel(id: string, signal?: AbortSignal) {
    return this.job(id, true, signal);
  }
  async authorize(
    id: string,
    quality: "auto" | number = "auto",
    signal?: AbortSignal,
  ): Promise<VideoTicket> {
    if (quality !== "auto" && (!Number.isSafeInteger(quality) || quality < 1))
      throw new MediaError(400, "invalid_quality");
    const path = videoPath(id);
    const g = await this.read(path + "/playback?quality=" + quality, signal);
    if (
      !record(g) ||
      g.id !== id ||
      (g.format !== "hls" && g.format !== "mp4") ||
      typeof g.expires_at !== "string" ||
      !Array.isArray(g.captions) ||
      !Array.isArray(g.previews)
    )
      invalid();
    const expiresAt = Date.parse(g.expires_at);
    if (!(expiresAt > Date.now())) throw new MediaError(403, "expired");
    const variants = levels(g.levels);
    if (quality !== "auto" && !variants.some((v) => v.quality === quality)) invalid();
    const url = (value: unknown, name: string) => {
      const prefix = path + "/assets/" + name + "?ticket=";
      if (
        typeof value !== "string" ||
        !value.startsWith(prefix) ||
        !/^[A-Za-z0-9_-]{1,1024}\.[a-f0-9]{64}$/.test(value.slice(prefix.length))
      )
        invalid();
      return this.origin + value;
    };
    const name =
      g.format === "mp4"
        ? "v" + variants[0].quality + ".mp4"
        : quality === "auto"
          ? "master.m3u8"
          : "v" + quality + ".m3u8";
    return {
      format: g.format,
      manifest: url(g.manifest, name),
      expiresAt,
      levels: variants,
      poster: url(g.poster, "poster.webp"),
      captions: g.captions.map((c) => {
        if (
          !record(c) ||
          typeof c.language !== "string" ||
          !/^[a-z]{2,3}(-[A-Z]{2})?$/.test(c.language) ||
          typeof c.label !== "string"
        )
          invalid();
        return {
          language: c.language,
          label: c.label,
          webvtt: url(c.webvtt, "sub_" + c.language + ".vtt"),
        };
      }),
      previews: g.previews.map((p, i) => {
        if (!record(p) || typeof p.time !== "number" || p.time < 0) invalid();
        return { time: p.time, url: url(p.url, "preview" + String(i).padStart(2, "0") + ".webp") };
      }),
    };
  }
  async thumbnail(id: string, signal?: AbortSignal) {
    return (await this.authorize(id, "auto", signal)).poster;
  }
  async subtitles(id: string, signal?: AbortSignal) {
    return (await this.authorize(id, "auto", signal)).captions;
  }
  async manifest(id: string, quality: "auto" | number = "auto", signal?: AbortSignal) {
    const grant = await this.authorize(id, quality, signal);
    if (grant.format !== "hls") throw new MediaError(409, "direct_video");
    const result = await fetch(grant.manifest, {
      signal,
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    if (!result.ok) throw new MediaError(result.status, "manifest_failed");
    const text = await result.text();
    if (!text.startsWith("#EXTM3U\n")) invalid();
    return text;
  }
}
