/**
 * Cloudflare Pages Advanced Mode Worker (_worker.js)
 * Intercepts /api/* requests on the edge and forwards all static assets to env.ASSETS.
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-platform, platform, x-api-platform, x-real-api",
};

const PLATFORMS = [
  {
    id: "next-toppers",
    name: "Next Toppers",
    description: "IOQM, Olympiads, CBSE & Crash Courses",
    available: true,
    icon: "award",
    color: "#8b5cf6",
  },
];

const NEXT_TOPPERS_HEADERS = {
  accept: "application/json, text/plain, */*",
  "content-type": "application/json",
  platform: "3",
  version: "1",
  Version: "1",
  app_id: "1770981347",
  extra_value: "NEXT400",
  "x-app-id": "1770981347",
  "x-extra-value": "NEXT400",
  origin: "https://nexttoppers.com",
  referer: "https://nexttoppers.com/",
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

async function getTabId(courseId) {
  try {
    const res = await fetch("https://course.nexttoppers.com/course/course-details", {
      method: "POST",
      headers: NEXT_TOPPERS_HEADERS,
      body: JSON.stringify({ course_id: String(courseId), parent_id: "0" }),
    });
    const data = await res.json();
    const tabs = data?.data || [];
    const contentTab = tabs.find((t) => t.type === "content");
    return contentTab ? String(contentTab.tab_id || contentTab.id) : "124";
  } catch {
    return "124";
  }
}

async function handleApiRequest(request, url) {
  const rawPath = url.pathname.replace(/\/+$/, "") || "/";
  const path = rawPath.replace(/^\/api\/(?:next-toppers|pw|khanglobal)\//, "/api/");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    // 1. /api/platforms
    if (path === "/api/platforms") {
      return json({ success: true, data: PLATFORMS });
    }

    // 2. /api/course/pdfurl - PDF URL resolution via StudyParcham content-details
    if (path === "/api/course/pdfurl") {
      const contentId = url.searchParams.get("content_id") || url.searchParams.get("contentId") || "";
      const courseId =
        url.searchParams.get("courseid") ||
        url.searchParams.get("course_id") ||
        url.searchParams.get("courseId") ||
        "";

      if (!contentId) {
        return json({ success: false, error: "content_id parameter is required" }, 400);
      }

      const query = `content_id=${encodeURIComponent(contentId)}${courseId ? `&courseid=${encodeURIComponent(courseId)}` : ""}`;
      const targetUrl = `https://platform.studyparcham.in/api/nexttoppers/content-details?${query}`;

      const upstream = await fetch(targetUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36",
          Accept: "application/json, text/plain, */*",
        },
      });

      if (upstream.ok) {
        const data = await upstream.json();
        const fileUrl = data?.data?.file_url || data?.file_url || "";
        if (!fileUrl) {
          return json({ success: false, error: "PDF URL not found in content details response", data }, 404);
        }
        return json({ success: true, file_url: fileUrl, data });
      }

      return json({ success: false, error: `Upstream error: HTTP ${upstream.status}` }, upstream.status);
    }

    // 3. /api/courses
    if (path === "/api/courses") {
      const res = await fetch("https://learntopper.pages.dev/api/nt/batches.json", {
        headers: {
          accept: "application/json, text/plain, */*",
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36",
        },
      });

      if (!res.ok) {
        return json({ success: false, error: `Upstream error: HTTP ${res.status}` }, res.status);
      }

      const payload = await res.json();
      const rawList = Array.isArray(payload)
        ? payload
        : [
            ...(Array.isArray(payload?.new) ? payload.new : []),
            ...(Array.isArray(payload?.old) ? payload.old : []),
          ];

      const seen = new Set();
      const courses = [];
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

      return json({ success: true, platform: "next-toppers", data: courses });
    }

    // 4. /api/course/subjects
    if (path === "/api/course/subjects") {
      const courseId = url.searchParams.get("courseId") || "";
      if (!courseId) return json({ success: false, error: "courseId is required" }, 400);

      const tabId = await getTabId(courseId);
      const res = await fetch("https://course.nexttoppers.com/course/all-content", {
        method: "POST",
        headers: NEXT_TOPPERS_HEADERS,
        body: JSON.stringify({
          course_id: String(courseId),
          folder_id: "0",
          page: "1",
          limit: "100",
          keyword: "",
          parent_course_id: "0",
          tab_type: "content",
          is_free: "",
          tab_id: String(tabId),
        }),
      });

      const body = await res.json();
      const rawList = body?.data || [];
      const subjects = rawList.map((item) => {
        const d = item.data || {};
        const counts = d.content_counts || {};
        const totalVideos = (counts.video?.free || 0) + (counts.video?.paid || 0);
        return {
          id: Number(item.entity_id || d.id),
          name: item.title || d.title || "Subject",
          videoCount: totalVideos || undefined,
          tileId: String(tabId),
        };
      });

      return json({ success: true, platform: "next-toppers", data: subjects });
    }

    // 5. /api/course/topics
    if (path === "/api/course/topics") {
      const courseId = url.searchParams.get("courseId") || "";
      const subjectId = url.searchParams.get("subjectId") || "";
      if (!courseId || !subjectId) {
        return json({ success: false, error: "courseId and subjectId are required" }, 400);
      }

      const tabId = await getTabId(courseId);
      const res = await fetch("https://course.nexttoppers.com/course/all-content", {
        method: "POST",
        headers: NEXT_TOPPERS_HEADERS,
        body: JSON.stringify({
          course_id: String(courseId),
          folder_id: String(subjectId),
          page: "1",
          limit: "100",
          keyword: "",
          parent_course_id: "0",
          tab_type: "content",
          is_free: "",
          tab_id: String(tabId),
        }),
      });

      const body = await res.json();
      const rawList = body?.data || [];
      const folders = rawList.filter((i) => i.type === "folder");
      const files = rawList.filter((i) => i.type === "file" || i.type === "test");

      if (folders.length > 0) {
        const topics = folders.map((item) => {
          const d = item.data || {};
          const counts = d.content_counts || {};
          const totalVideos = (counts.video?.free || 0) + (counts.video?.paid || 0);
          return {
            id: Number(item.entity_id || d.id),
            name: item.title || d.title || "Topic",
            videoCount: totalVideos || undefined,
            tileId: String(tabId),
          };
        });
        return json({ success: true, platform: "next-toppers", data: topics });
      }

      if (files.length > 0) {
        return json({
          success: true,
          platform: "next-toppers",
          data: [
            {
              id: Number(subjectId),
              name: "All Lectures & Notes",
              videoCount: files.length,
              tileId: String(tabId),
              isLeaf: true,
            },
          ],
        });
      }

      return json({ success: true, platform: "next-toppers", data: [] });
    }

    // 6. /api/course/lectures
    if (path === "/api/course/lectures") {
      const courseId = url.searchParams.get("courseId") || "";
      const topicId = url.searchParams.get("topicId") || "";
      if (!courseId || !topicId) {
        return json({ success: false, error: "courseId and topicId are required" }, 400);
      }

      const tabId = await getTabId(courseId);
      const res = await fetch("https://course.nexttoppers.com/course/all-content", {
        method: "POST",
        headers: NEXT_TOPPERS_HEADERS,
        body: JSON.stringify({
          course_id: String(courseId),
          folder_id: String(topicId),
          page: "1",
          limit: "100",
          keyword: "",
          parent_course_id: "0",
          tab_type: "content",
          is_free: "",
          tab_id: String(tabId),
        }),
      });

      const body = await res.json();
      const rawList = body?.data || [];

      const folders = rawList.filter((i) => i.type === "folder");
      if (folders.length > 0) {
        const items = folders.map((item) => {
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
        return json({ success: true, platform: "next-toppers", data: items });
      }

      const lectures = rawList
        .filter((item) => item.type === "file" || item.type === "test")
        .map((item) => {
          const d = item.data || {};
          const isDoc = d.file_type === 1;
          const isTest = item.type === "test";
          const contentType = isTest ? 5 : isDoc ? 3 : 2;

          let parsedDownloadUrls = [];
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
            if (cand && (cand.includes(".mp4") || cand.includes(".m3u8") || cand.includes(".mpd") || cand.includes(".pdf"))) {
              videoUrl = cand;
            }
          }

          const duration =
            typeof d.duration === "number" ? d.duration : parseInt(d.duration || "0", 10) || 0;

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
              : parsedDownloadUrls.filter(
                  (b) => b?.url && (b.url.includes(".m3u8") || b.url.includes(".mp4") || b.url.includes(".mpd"))
                ),
            isLocked: d.is_locked === 1 || d.is_locked === "1",
            originalLocked: d.is_locked === 1 || d.is_locked === "1",
            isYouTube,
          };
        });

      return json({ success: true, platform: "next-toppers", data: lectures });
    }

    // 7. /api/video/stream
    if (path === "/api/video/stream") {
      const directUrl = url.searchParams.get("url") || "";
      if (directUrl && directUrl.startsWith("http")) {
        return json({
          success: true,
          directUrl,
          url: directUrl,
          type: directUrl.includes(".mpd") ? "dash" : directUrl.includes(".m3u8") ? "hls" : "mp4",
        });
      }

      const vdcId = url.searchParams.get("vdcId") || "";
      if (!vdcId) return json({ success: false, error: "vdcId or url is required" }, 400);

      const workerUrl = `https://api.learn-topper.workers.dev/api/video/nt?vdcId=${encodeURIComponent(vdcId)}`;
      const workerRes = await fetch(workerUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36",
          Accept: "application/json, text/plain, */*",
        },
      });

      if (workerRes.ok) {
        const data = await workerRes.json();
        const payload = data?.data ?? data;
        const streamUrl =
          payload?.url ||
          payload?.directUrl ||
          payload?.file_url ||
          payload?.file_url_hls ||
          payload?.streamUrl ||
          (typeof payload === "string" ? payload : "");

        if (streamUrl) {
          const token = String(payload?.token || "").trim();
          let licenseUrl = String(payload?.licenseUrl || "").trim();
          if (!licenseUrl && token) {
            const lic = new URL("https://license.videocrypt.com/validateLicense");
            lic.searchParams.set("pallyconCustomdataV2", token);
            licenseUrl = lic.toString();
          }
          const isDash = streamUrl.includes(".mpd") || String(payload?.directUrl || "").includes(".mpd");
          return json({
            success: true,
            url: streamUrl,
            directUrl: payload?.directUrl || streamUrl,
            type: isDash ? "dash" : "hls",
            token,
            licenseUrl,
            bitrates: payload?.bitrate_urls || payload?.bitrates || [],
          });
        }
      }

      return json({ success: false, error: "Stream URL not available" }, 404);
    }

    // 8. /api/proxy/stream
    if (path === "/api/proxy/stream") {
      const rawUrl = url.searchParams.get("url") || "";
      if (!rawUrl) return new Response("url parameter required", { status: 400 });

      const target = decodeURIComponent(rawUrl);
      const upstream = await fetch(target, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36",
          Referer: "https://nexttoppers.com/",
          Origin: "https://nexttoppers.com",
        },
      });

      const responseHeaders = new Headers(upstream.headers);
      responseHeaders.set("Access-Control-Allow-Origin", "*");
      responseHeaders.set("Access-Control-Allow-Headers", "*");
      const filename = url.searchParams.get("filename");
      if (filename) {
        responseHeaders.set("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
      }
      return new Response(upstream.body, {
        status: upstream.status,
        headers: responseHeaders,
      });
    }

    return json({ success: false, error: `Route not found: ${path}` }, 404);
  } catch (err) {
    return json({ success: false, error: String(err?.message || err) }, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. API routes
    if (url.pathname.startsWith("/api")) {
      return handleApiRequest(request, url);
    }

    // 2. Static assets (SPA fallback)
    if (env && env.ASSETS) {
      const response = await env.ASSETS.fetch(request);
      if (response.status === 404 && !url.pathname.includes(".")) {
        return env.ASSETS.fetch(new URL("/", request.url));
      }
      return response;
    }

    return new Response("Not Found", { status: 404 });
  },
};
