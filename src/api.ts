import type { Course, Subject, Topic, Lecture, Platform } from "./types";

const BATCHES_URL = "https://learntopper.pages.dev/api/nt/batches.json";
const NT_WORKER_BASE = "https://nt.learn-topper.workers.dev";
const tabIdCache = new Map<number, string>();

export interface StreamResponse {
  url: string;
  token?: string;
  type?: "dash" | "hls";
  licenseUrl?: string;
  directUrl?: string;
  bitrates?: Array<{ title: string; url: string }>;
}

export function parseWorkerMedia(data: any): StreamResponse | null {
  if (!data) return null;
  if (typeof data === "string" && data.startsWith("http")) {
    return {
      url: data,
      directUrl: data,
      type: data.includes(".mpd") ? "dash" : "hls",
    };
  }

  const payload = data.data ?? data;
  if (typeof payload === "string" && payload.startsWith("http")) {
    return {
      url: payload,
      directUrl: payload,
      type: payload.includes(".mpd") ? "dash" : "hls",
    };
  }

  const url =
    payload?.url ||
    payload?.directUrl ||
    payload?.file_url ||
    payload?.file_url_hls ||
    payload?.streamUrl ||
    payload?.stream_url ||
    payload?.videoUrl ||
    payload?.video_url ||
    payload?.link?.file_url ||
    payload?.link?.file_url_hls ||
    data?.url ||
    data?.directUrl ||
    data?.file_url;

  if (url && typeof url === "string") {
    const rawToken = payload?.token || payload?.link?.token || data?.token || "";
    const token = String(rawToken).replace(/\\\//g, "/").trim();
    let licenseUrl = payload?.licenseUrl || payload?.link?.licenseUrl || data?.licenseUrl || "";
    if (!licenseUrl && token) {
      licenseUrl = `https://license.videocrypt.com/validateLicense?pallyconCustomdataV2=${encodeURIComponent(token)}`;
    }
    const bitrates = payload?.bitrate_urls || payload?.bitrateUrls || payload?.bitrates || data?.bitrates;
    return {
      url,
      directUrl: payload?.directUrl || url,
      type: payload?.type || (url.includes(".mpd") ? "dash" : "hls"),
      token,
      licenseUrl,
      bitrates: Array.isArray(bitrates) ? bitrates : undefined,
    };
  }
  return null;
}

export async function fetchPlatforms(): Promise<Platform[]> {
  return [
    {
      id: "next-toppers",
      name: "Next Toppers",
      description: "IOQM, Olympiads, CBSE & Crash Courses",
      available: true,
      color: "#8b5cf6",
    },
  ];
}

function normalizeBatches(payload: any): Course[] {
  const rawList: any[] = Array.isArray(payload)
    ? payload
    : [
        ...(Array.isArray(payload?.new) ? payload.new : []),
        ...(Array.isArray(payload?.old) ? payload.old : []),
      ];

  const seen = new Set<number>();
  const courses: Course[] = [];
  for (const c of rawList) {
    const id = Number(c.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const mrp = parseFloat(c.mrp) || 0;
    const offerPrice = parseFloat(c.offer_price) || 0;
    courses.push({
      id,
      name: c.title || c.name || "Untitled Course",
      imageUrl: c.thumbnail || c.cover_image || "",
      price: mrp || undefined,
      finalPrice: offerPrice || undefined,
      description: c.cat_title || c.slug || "",
    });
  }
  return courses;
}

export async function fetchCourses(_platform?: string): Promise<Course[]> {
  // 1. Direct fetch from batches JSON
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    const resp = await fetch(BATCHES_URL, {
      signal: controller.signal,
      headers: { Accept: "application/json, text/plain, */*" },
    });
    clearTimeout(timeoutId);
    if (resp.ok) {
      const payload = await resp.json();
      const normalized = normalizeBatches(payload);
      if (normalized.length > 0) return normalized;
    }
  } catch (err) {
    console.warn("[fetchCourses] Direct batches.json fetch failed, trying worker courses:", err);
  }

  // 2. Direct fallback to nt.learn-topper.workers.dev/courses
  try {
    const resp = await fetch(`${NT_WORKER_BASE}/courses`);
    if (resp.ok) {
      const payload = await resp.json();
      const list = payload?.data || payload;
      let rawList: any[] = [];
      if (Array.isArray(list)) {
        for (const item of list) {
          if (item?.layout_type === "course_list_layout" && Array.isArray(item.list)) {
            rawList.push(...item.list);
          } else if (item?.id && item?.title) {
            rawList.push(item);
          }
        }
      }
      if (rawList.length > 0) {
        return rawList.map((c: any) => ({
          id: Number(c.id),
          name: c.title || c.name || "Course",
          imageUrl: c.thumbnail || c.cover_image || "",
          price: c.mrp ? parseFloat(c.mrp) : undefined,
          finalPrice: c.offer_price ? parseFloat(c.offer_price) : undefined,
          description: c.cat_title || c.slug || "",
        }));
      }
    }
  } catch (err) {
    console.warn("[fetchCourses] Worker courses fetch failed:", err);
  }

  return [];
}

async function getCourseTabId(courseId: number): Promise<string> {
  if (tabIdCache.has(courseId)) return tabIdCache.get(courseId)!;
  try {
    const res = await fetch(`${NT_WORKER_BASE}/course/course-details`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ course_id: String(courseId), parent_id: "0" }),
    });
    if (res.ok) {
      const data = await res.json();
      const tabs: any[] = data?.data || [];
      const contentTab = tabs.find((t: any) => t.type === "content");
      const tabId = contentTab ? String(contentTab.tab_id || contentTab.id) : "124";
      tabIdCache.set(courseId, tabId);
      return tabId;
    }
  } catch (err) {
    console.warn(`[getCourseTabId] Worker tab fetch failed for course ${courseId}:`, err);
  }
  return "124";
}

async function fetchCourseAllContent(courseId: number, folderId: number | string, tabId: string): Promise<any[]> {
  const res = await fetch(`${NT_WORKER_BASE}/course/all-content`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      course_id: String(courseId),
      folder_id: String(folderId),
      page: "1",
      limit: "100",
      keyword: "",
      parent_course_id: "0",
      tab_type: "content",
      is_free: "",
      tab_id: String(tabId),
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json?.data || [];
}

export async function fetchSubjects(courseId: number, _platform?: string): Promise<Subject[]> {
  try {
    const tabId = await getCourseTabId(courseId);
    const rawList = await fetchCourseAllContent(courseId, "0", tabId);
    if (Array.isArray(rawList) && rawList.length > 0) {
      return rawList.map((item: any) => {
        const d = item.data || {};
        const counts = d.content_counts || {};
        const totalVideos = (counts.video?.free || 0) + (counts.video?.paid || 0);
        return {
          id: Number(item.entity_id || d.id),
          name: item.title || d.title || "Subject",
          videoCount: totalVideos || undefined,
        };
      });
    }
  } catch (err) {
    console.warn("[fetchSubjects] Direct worker fetch failed:", err);
  }

  return [];
}

export async function fetchTopics(courseId: number, subjectId: number, _platform?: string): Promise<Topic[]> {
  try {
    const tabId = await getCourseTabId(courseId);
    const rawList = await fetchCourseAllContent(courseId, subjectId, tabId);
    if (Array.isArray(rawList)) {
      const folders = rawList.filter((i: any) => i.type === "folder");
      const files = rawList.filter((i: any) => i.type === "file" || i.type === "test");

      if (folders.length > 0) {
        return folders.map((item: any) => {
          const d = item.data || {};
          const counts = d.content_counts || {};
          const totalVideos = (counts.video?.free || 0) + (counts.video?.paid || 0);
          return {
            id: Number(item.entity_id || d.id),
            name: item.title || d.title || "Topic",
            videoCount: totalVideos || undefined,
          };
        });
      }

      if (files.length > 0) {
        return [
          {
            id: Number(subjectId),
            name: "All Lectures & Notes",
            videoCount: files.length,
            isLeaf: true,
          },
        ];
      }
    }
  } catch (err) {
    console.warn("[fetchTopics] Direct worker fetch failed:", err);
  }

  return [];
}

export async function fetchLectures(
  courseId: number,
  topicId: number,
  _subjectId?: number,
  _platform?: string
): Promise<Lecture[]> {
  try {
    const tabId = await getCourseTabId(courseId);
    const rawList = await fetchCourseAllContent(courseId, topicId, tabId);
    if (Array.isArray(rawList) && rawList.length > 0) {
      const folders = rawList.filter((i: any) => i.type === "folder");
      if (folders.length > 0) {
        return folders.map((item: any) => {
          const d = item.data || {};
          const counts = d.content_counts || {};
          const totalVideos = (counts.video?.free || 0) + (counts.video?.paid || 0);
          return {
            id: Number(item.entity_id || d.id),
            name: item.title || d.title || "Folder",
            contentType: 0,
            duration: 0,
            thumbnailUrl: d.thumbnail || item.thumbnail || "",
            videoUrl: "",
            vdcId: "",
            bitrateUrls: [],
            isLocked: false,
            originalLocked: false,
            videoCount: totalVideos || undefined,
          };
        });
      }

      return rawList
        .filter((item: any) => item.type === "file" || item.type === "test")
        .map((item: any) => {
          const d = item.data || {};
          const isDoc = d.file_type === 1;
          const isTest = item.type === "test";
          const contentType = isTest ? 5 : (isDoc ? 3 : 2);

          let parsedDownloadUrls: any[] = [];
          if (d.download_urls) {
            if (typeof d.download_urls === "string") {
              try {
                parsedDownloadUrls = JSON.parse(d.download_urls);
              } catch {
                parsedDownloadUrls = [];
              }
            } else if (Array.isArray(d.download_urls)) {
              parsedDownloadUrls = d.download_urls;
            }
          }

          const isYouTube = d.video_type === 1;
          let videoUrl = "";
          if (isYouTube) {
            const ytMatch = (d.thumbnail || "").match(/\/vi\/([^/]+)\//);
            videoUrl = ytMatch ? `https://www.youtube.com/watch?v=${ytMatch[1]}` : "";
          } else {
            const cand = d.file_url || d.download_url || "";
            if (cand && (cand.includes(".mp4") || cand.includes(".m3u8"))) {
              videoUrl = cand;
            }
          }

          const duration = typeof d.duration === "number" ? d.duration : parseInt(d.duration || "0", 10) || 0;
          let thumbnailUrl = d.thumbnail || item.thumbnail || "";
          if (thumbnailUrl && !thumbnailUrl.trim()) thumbnailUrl = "";
          if (!thumbnailUrl && isYouTube) {
            const ytMatch2 = (d.thumbnail || "").match(/\/vi\/([^/]+)\//);
            if (ytMatch2) thumbnailUrl = `https://i.ytimg.com/vi/${ytMatch2[1]}/hqdefault.jpg`;
          }
          if (!thumbnailUrl && contentType === 2) {
            thumbnailUrl = "https://admin.nexttoppers.com/public/assets/dist/img/new-image/videoThumbnailImg.png";
          }

          return {
            id: Number(item.entity_id || d.id),
            name: item.title || d.title || (isDoc ? "Study Note PDF" : "Lecture"),
            contentType,
            duration,
            thumbnailUrl,
            videoUrl,
            vdcId: d.vdc_id || "",
            bitrateUrls: d.vdc_id
              ? []
              : parsedDownloadUrls.filter((b: any) => b?.url && (b.url.includes(".m3u8") || b.url.includes(".mp4"))),
            isLocked: d.is_locked === 1 || d.is_locked === "1",
            originalLocked: d.is_locked === 1 || d.is_locked === "1",
            isYouTube,
          };
        });
    }
  } catch (err) {
    console.warn("[fetchLectures] Direct worker fetch failed:", err);
  }

  return [];
}

export async function fetchVideoStream(vdcId: string, _platform?: string): Promise<StreamResponse> {
  // 1. Direct fetch from Next Toppers Combined Worker
  try {
    const resp = await fetch(`${NT_WORKER_BASE}/get-url?vdcid=${encodeURIComponent(vdcId)}`);
    if (resp.ok) {
      const data = await resp.json();
      const streamInfo = parseWorkerMedia(data);
      if (streamInfo?.url) {
        return streamInfo;
      }
    }
  } catch (err) {
    console.warn("[fetchVideoStream] nt.learn-topper.workers.dev call failed:", err);
  }

  // 2. Direct fallback to api.learn-topper.workers.dev
  const workerUrl = `https://api.learn-topper.workers.dev/api/video/nt?id=${encodeURIComponent(vdcId)}`;
  try {
    const resp = await fetch(workerUrl);
    if (resp.ok) {
      const data = await resp.json();
      const streamInfo = parseWorkerMedia(data);
      if (streamInfo?.url) {
        return streamInfo;
      }
    }
  } catch (err) {
    console.warn("[fetchVideoStream] Direct worker call failed:", err);
  }

  throw new Error("Unable to resolve video stream from worker");
}

export async function fetchPdfUrl(contentId: number | string, courseId?: number | string): Promise<string> {
  // 1. Direct fetch from Next Toppers Combined Worker content-details (decrypts AES-128 payload)
  try {
    const workerUrl = `${NT_WORKER_BASE}/content-details?content_id=${encodeURIComponent(String(contentId))}${courseId ? `&course_id=${encodeURIComponent(String(courseId))}` : ""}`;
    const resp = await fetch(workerUrl);
    if (resp.ok) {
      const data = await resp.json();
      const fileUrl = data?.direct_link || data?.decrypted_data?.file_url || data?.file_url || data?.data?.file_url;
      if (fileUrl && typeof fileUrl === "string" && fileUrl.startsWith("http")) {
        return fileUrl;
      }
    }
  } catch (err) {
    console.warn("[fetchPdfUrl] nt.learn-topper.workers.dev content-details failed:", err);
  }

  // 2. Direct fetch from StudyParcham content-details API
  try {
    const query = `content_id=${encodeURIComponent(String(contentId))}${courseId ? `&courseid=${encodeURIComponent(String(courseId))}` : ""}`;
    const directUrl = `https://platform.studyparcham.in/api/nexttoppers/content-details?${query}`;
    const resp = await fetch(directUrl);
    if (resp.ok) {
      const data = await resp.json();
      const fileUrl = data?.data?.file_url || data?.file_url;
      if (fileUrl && typeof fileUrl === "string" && fileUrl.startsWith("http")) {
        return fileUrl;
      }
    }
  } catch (err) {
    console.warn("[fetchPdfUrl] StudyParcham API failed:", err);
  }

  throw new Error("Unable to resolve PDF URL from any provider");
}
