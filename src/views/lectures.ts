import { el, esc, spinner, formatDuration, skeletonLecRows } from "../utils";
import { navigate } from "../store";
import { fetchLectures, fetchVideoStream, fetchTopics, fetchPdfUrl } from "../api";
import { buildHeader } from "./header";
import type { Lecture, Topic } from "../types";
import type { StreamResponse } from "../api";

let playerRef: any = null;
let hlsRef: any = null;

function destroyPlayer() {
  if (playerRef) {
    try {
      playerRef.destroy();
    } catch {}
    playerRef = null;
  }
  if (hlsRef) {
    try {
      hlsRef.destroy();
    } catch {}
    hlsRef = null;
  }
}

function closeModal() {
  const m = document.getElementById("vmodal");
  if (!m) return;
  const v = m.querySelector<HTMLVideoElement>("video");
  if (v) {
    v.pause();
    v.src = "";
  }
  destroyPlayer();
  m.classList.remove("open");
  setTimeout(() => m.remove(), 260);
}

function closePdfModal() {
  const m = document.getElementById("pdfmodal");
  if (!m) return;
  m.classList.remove("open");
  setTimeout(() => m.remove(), 260);
}

function getMentionedFileName(url: string, title: string): string {
  try {
    const raw = url.split("/").pop()?.split("?")[0] || "";
    const decoded = decodeURIComponent(raw.replace(/\+/g, " "));
    if (decoded && decoded.toLowerCase().endsWith(".pdf")) {
      return decoded;
    }
  } catch {}
  let safeTitle = (title || "Document").trim().replace(/[/\\?%*:|"<>]/g, "_");
  if (!safeTitle.toLowerCase().endsWith(".pdf")) {
    safeTitle += ".pdf";
  }
  return safeTitle;
}

async function downloadPdfFile(url: string, targetFileName: string) {
  const btn = document.getElementById("pdf-download-btn");
  const origHtml = btn ? btn.innerHTML : "";
  if (btn) {
    btn.classList.add("loading");
    btn.innerHTML = `
      <svg class="spin-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
      <span>Downloading…</span>
    `;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = targetFileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 20000);

    if (btn) {
      btn.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="20 6 9 17 4 12"/></svg>
        <span>Downloaded</span>
      `;
      setTimeout(() => {
        if (btn) {
          btn.classList.remove("loading");
          btn.innerHTML = origHtml;
        }
      }, 2500);
    }
  } catch (err) {
    console.warn("[downloadPdfFile] Direct fetch failed, fallback to direct download link:", err);
    const link = document.createElement("a");
    link.href = url;
    link.download = targetFileName;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (btn) {
      btn.classList.remove("loading");
      btn.innerHTML = origHtml;
    }
  }
}

async function openPdfViewer(lec: Lecture, courseId: number) {
  document.getElementById("pdfmodal")?.remove();
  const modal = el("div", "vmodal");
  modal.id = "pdfmodal";

  modal.innerHTML = `
    <div class="vmodal-backdrop"></div>
    <div class="vmodal-box" style="max-width:480px; width:92%; margin:auto; border-radius:var(--radius-lg); overflow:hidden;">
      <div class="vmodal-hdr" style="padding:14px 18px;">
        <div style="display:flex; align-items:center; gap:8px; min-width:0; flex:1; padding-right:12px;">
          <span style="display:inline-flex; align-items:center; justify-content:center; padding:2px 7px; background:rgba(245,158,11,0.15); color:#f59e0b; border-radius:4px; font-size:11px; font-weight:700; flex-shrink:0;">PDF</span>
          <span class="vmodal-title" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:0.95rem;">${esc(lec.name)}</span>
        </div>
        <button class="vmodal-close" title="Close" style="flex-shrink:0;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>

      <div class="pdf-modal-card">
        <div id="pdf-loading-state" style="display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:220px; gap:14px; color:var(--tx-muted); font-size:14px; padding:32px;">
          ${spinner(36)}
          <span>Fetching PDF document…</span>
        </div>

        <div id="pdf-content-state" style="display:none; flex-direction:column; padding:28px 20px 28px; align-items:center; text-align:center;">
          <div class="pdf-big-icon">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
              <polyline points="10 9 9 9 8 9"/>
            </svg>
          </div>
          <h2 class="pdf-doc-title">${esc(lec.name)}</h2>
          <div class="pdf-doc-filename" id="pdf-doc-filename"></div>

          <!-- 2 Options: See on Left, Download on Right -->
          <div class="pdf-two-options" style="width:100%; margin-top:4px;">
            <a id="pdf-see-btn" href="#" target="_blank" rel="noopener noreferrer" class="pdf-btn-opt pdf-btn-see" title="Open PDF in new tab">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
              <span>See</span>
            </a>

            <button id="pdf-download-btn" class="pdf-btn-opt pdf-btn-download" title="Download PDF to device">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              <span>Download</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  requestAnimationFrame(() => modal.classList.add("open"));
  modal.querySelector(".vmodal-close")!.addEventListener("click", closePdfModal);
  modal.querySelector(".vmodal-backdrop")!.addEventListener("click", closePdfModal);

  const loadingState = modal.querySelector<HTMLElement>("#pdf-loading-state")!;
  const contentState = modal.querySelector<HTMLElement>("#pdf-content-state")!;
  const fileNameEl = modal.querySelector<HTMLElement>("#pdf-doc-filename")!;
  const seeBtn = modal.querySelector<HTMLAnchorElement>("#pdf-see-btn")!;
  const downloadBtn = modal.querySelector<HTMLButtonElement>("#pdf-download-btn")!;

  let pdfUrl =
    lec.videoUrl && (lec.videoUrl.includes(".pdf") || !lec.videoUrl.includes("/video/"))
      ? lec.videoUrl
      : "";

  if (!pdfUrl) {
    try {
      pdfUrl = await fetchPdfUrl(lec.id, courseId);
      lec.videoUrl = pdfUrl;
    } catch (err: any) {
      loadingState.innerHTML = `
        <div style="color:var(--red); text-align:center; padding:24px;">
          <p style="font-weight:700; font-size:15px; margin-bottom:8px;">Failed to fetch PDF</p>
          <small style="color:var(--tx-muted);">${esc(err?.message || String(err))}</small>
        </div>
      `;
      return;
    }
  }

  if (pdfUrl) {
    const finalFileName = getMentionedFileName(pdfUrl, lec.name);
    fileNameEl.textContent = finalFileName;

    // 1. Left Option: See (Opens in new tab)
    seeBtn.href = pdfUrl;

    // 2. Right Option: Download (Downloads with exact finalFileName)
    downloadBtn.addEventListener("click", () => {
      downloadPdfFile(pdfUrl, finalFileName);
    });

    loadingState.style.display = "none";
    contentState.style.display = "flex";
  }
}

function ensurePlayerLibs(cb: () => void) {
  let loaded = 0;
  const total = 2;
  const check = () => {
    loaded++;
    if (loaded >= total) cb();
  };

  // 1. Shaka Player (for MPEG-DASH & Widevine DRM)
  if ((window as any).shaka) {
    loaded++;
  } else {
    const s1 = document.createElement("script");
    s1.src = "https://cdn.jsdelivr.net/npm/shaka-player@4.9.4/dist/shaka-player.compiled.js";
    s1.onload = () => {
      try {
        (window as any).shaka.polyfill.installAll();
      } catch {}
      check();
    };
    s1.onerror = check;
    document.head.appendChild(s1);
  }

  // 2. HLS.js (for direct HLS streams)
  if ((window as any).Hls) {
    loaded++;
  } else {
    const s2 = document.createElement("script");
    s2.src = "https://cdn.jsdelivr.net/npm/hls.js@1.5.15/dist/hls.min.js";
    s2.onload = check;
    s2.onerror = check;
    document.head.appendChild(s2);
  }

  if (loaded >= total) cb();
}

function getActualStreamUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const actualUrl = rawUrl.trim();
  if (!/^https?:\/\//i.test(actualUrl)) return "";
  return actualUrl;
}

function buildDownloaderHref(rawUrl?: string): string {
  const actualUrl = getActualStreamUrl(rawUrl);
  return actualUrl ? `https://learntopper.in/downloader?${actualUrl}` : "";
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

const COPY_ICON_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const CHECK_ICON_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

function openPlayer(title: string, streamInfo: StreamResponse | string, bitrates?: { title: string; url: string }[]) {
  document.getElementById("vmodal")?.remove();
  const modal = el("div", "vmodal");
  modal.id = "vmodal";

  const streamUrl = typeof streamInfo === "string" ? streamInfo : streamInfo.url;
  const rawLic = typeof streamInfo === "string" ? undefined : streamInfo.licenseUrl;
  const rawToken = typeof streamInfo === "string" ? undefined : (streamInfo as any).token;
  const token = rawToken ? String(rawToken).replace(/\\\//g, "/").trim() : undefined;
  let licenseUrl = rawLic;
  if (!licenseUrl && token) {
    licenseUrl = `https://license.videocrypt.com/validateLicense?pallyconCustomdataV2=${encodeURIComponent(token)}`;
  }
  const hasDirectHls = typeof streamInfo !== "string" && !!(streamInfo as any).directUrl;
  const effectiveUrl = hasDirectHls ? (streamInfo as any).directUrl : streamUrl;
  const isDash = effectiveUrl.includes(".mpd") || streamUrl.includes(".mpd");
  const effectiveLic = isDash ? licenseUrl : (hasDirectHls && !licenseUrl ? undefined : licenseUrl);
  const fallbackHls = hasDirectHls ? undefined : (typeof streamInfo !== "string" ? (streamInfo as any).directUrl : undefined);

  const isYt = streamUrl.includes("youtube.com") || streamUrl.includes("youtu.be");
  let ytId = "";
  if (isYt) {
    const m = streamUrl.match(/(?:v=|\/embed\/|\/vi\/|youtu\.be\/|\/v\/)([^&?#/]+)/);
    ytId = m ? m[1] : "";
  }

  let currentStreamUrl = getActualStreamUrl(effectiveUrl);
  const initialDownloadHref = buildDownloaderHref(effectiveUrl);

  let qualitySelectorHtml = "";
  if (bitrates && bitrates.length > 1 && !isYt) {
    qualitySelectorHtml = `
      <div class="vmodal-qualities">
        <span>Quality:</span>
        ${bitrates
          .map(
            (b, idx) =>
              `<button class="quality-btn" data-url="${esc(b.url)}" style="background:${idx === 0 ? "var(--ac)" : "var(--sf2)"}; color:${idx === 0 ? "#fff" : "var(--tx)"};">${esc(b.title)}p</button>`
          )
          .join("")}
      </div>
    `;
  }

  const playerContentHtml = isYt && ytId
    ? `<iframe src="https://www.youtube.com/embed/${esc(ytId)}?autoplay=1&rel=0" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen style="width:100%;height:100%;min-height:360px;aspect-ratio:16/9;border-radius:8px;border:none;"></iframe>`
    : `<video id="hls-video" controls playsinline style="width:100%;height:100%;border-radius:8px;"></video>`;

  modal.innerHTML = `
    <div class="vmodal-backdrop"></div>
    <div class="vmodal-box">
      <div class="vmodal-hdr">
        <span class="vmodal-title">${esc(title)}</span>
        <div class="vmodal-hdr-actions">
          ${
            initialDownloadHref
              ? `<a id="vmodal-download-btn" class="vmodal-dl-btn" href="${esc(initialDownloadHref)}" target="_blank" rel="noopener noreferrer" title="Download lecture" aria-label="Download lecture">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="7 10 12 15 17 10"/>
                    <line x1="12" y1="15" x2="12" y2="3"/>
                  </svg>
                </a>
                <button id="vmodal-copy-btn" type="button" class="vmodal-copy-btn" title="Copy stream URL" aria-label="Copy stream URL">
                  ${COPY_ICON_SVG}
                </button>`
              : ""
          }
          <button class="vmodal-close" title="Close" aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
      </div>
      <div class="vmodal-player" style="display:flex;align-items:center;justify-content:center;background:#000;border-radius:8px;overflow:hidden;">
        ${playerContentHtml}
      </div>
      ${qualitySelectorHtml}
      <div class="vmodal-info">
        <span class="vmodal-live-dot"></span>
        <span class="vmodal-stream-label">${isYt ? "YouTube Stream &bull; HD Playback" : "Stream active &bull; Unlocked HD Playback"}</span>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  requestAnimationFrame(() => modal.classList.add("open"));
  modal.querySelector(".vmodal-close")!.addEventListener("click", closeModal);
  modal.querySelector(".vmodal-backdrop")!.addEventListener("click", closeModal);

  const downloadBtn = modal.querySelector<HTMLAnchorElement>("#vmodal-download-btn");
  const copyBtn = modal.querySelector<HTMLButtonElement>("#vmodal-copy-btn");
  let copyResetTimer: ReturnType<typeof setTimeout> | null = null;

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      if (!currentStreamUrl) return;
      const copied = await copyToClipboard(currentStreamUrl);
      if (copied) {
        copyBtn.classList.add("copied");
        copyBtn.innerHTML = CHECK_ICON_SVG;
        showToast("Stream URL copied!");
        if (copyResetTimer) clearTimeout(copyResetTimer);
        copyResetTimer = setTimeout(() => {
          copyBtn.classList.remove("copied");
          copyBtn.innerHTML = COPY_ICON_SVG;
        }, 1800);
      } else {
        showToast("Failed to copy stream URL");
      }
    });
  }

  const updateDownloadLink = (activeUrl?: string) => {
    const actual = getActualStreamUrl(activeUrl);
    if (!actual) return;
    currentStreamUrl = actual;
    if (downloadBtn) {
      downloadBtn.href = `https://learntopper.in/downloader?${actual}`;
    }
  };

  if (isYt) return;

  const video = modal.querySelector<HTMLVideoElement>("#hls-video")!;

  function playSource(url: string, lic?: string, fallbackHlsUrl?: string) {
    destroyPlayer();
    updateDownloadLink(url);

    ensurePlayerLibs(async () => {
      const shaka = (window as any).shaka;
      const Hls = (window as any).Hls;
      const isDash = url.includes(".mpd");

      // Helper: play via HLS.js
      function playHls(hlsUrl: string) {
        updateDownloadLink(hlsUrl);
        if (Hls?.isSupported()) {
          const hls = new Hls({ enableWorker: true, maxBufferLength: 30 });
          hlsRef = hls;
          hls.loadSource(hlsUrl);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, (_: any, data: any) => {
            if (data?.levels && data.levels.length > 1) {
              const qualityHtml = `
                <div class="vmodal-qualities">
                  <span>Quality:</span>
                  <button class="hls-quality-btn" data-level="-1" style="background:var(--ac); color:#fff;">Auto</button>
                  ${data.levels
                    .map(
                      (lvl: any, idx: number) =>
                        `<button class="hls-quality-btn" data-level="${idx}" style="background:var(--sf2); color:var(--tx);">${lvl.height ? lvl.height + "p" : "Level " + (idx + 1)}</button>`
                    )
                    .join("")}
                </div>
              `;
              const existingQualities = modal.querySelector(".vmodal-qualities");
              if (existingQualities) {
                existingQualities.outerHTML = qualityHtml;
              } else {
                const playerBox = modal.querySelector(".vmodal-player");
                if (playerBox) playerBox.insertAdjacentHTML("afterend", qualityHtml);
              }
              modal.querySelectorAll<HTMLButtonElement>(".hls-quality-btn").forEach((btn) => {
                btn.addEventListener("click", () => {
                  modal.querySelectorAll(".hls-quality-btn").forEach((b) => {
                    (b as HTMLElement).style.background = "var(--sf2)";
                    (b as HTMLElement).style.color = "var(--tx)";
                  });
                  btn.style.background = "var(--ac)";
                  btn.style.color = "#fff";
                  const lvl = parseInt(btn.getAttribute("data-level") || "-1", 10);
                  hls.currentLevel = lvl;
                });
              });
            }
            video.play().catch(() => {});
          });
          hls.on(Hls.Events.ERROR, (_: unknown, d: { fatal: boolean }) => {
            if (d.fatal) {
              destroyPlayer();
              video.src = hlsUrl;
              video.play().catch(() => {});
            }
          });
        } else {
          // Native HLS support (Safari & iOS)
          video.src = hlsUrl;
          video.play().catch(() => {});
        }
      }

      // Case 1: direct non-DRM HLS url is provided — play it immediately
      if (!isDash && url.includes(".m3u8")) {
        playHls(url);
        return;
      }

      // Case 2: DASH stream — try Shaka Player (Widevine DRM)
      if (isDash && shaka) {
        try {
          const player = new shaka.Player(video);
          playerRef = player;

          player.addEventListener("error", (event: any) => {
            console.error("Shaka error:", event.detail?.code, event.detail?.message);
          });

          if (lic) {
            player.configure({
              drm: {
                servers: { "com.widevine.alpha": lic },
                advanced: {
                  "com.widevine.alpha": {
                    videoRobustness: "SW_SECURE_CRYPTO",
                    audioRobustness: "SW_SECURE_CRYPTO",
                  },
                },
              },
            });
          }

          // Direct load CloudFront .mpd (CORS enabled by CloudFront)
          await player.load(url);
          await video.play().catch(() => {});
          return;
        } catch (err) {
          console.warn("Shaka DASH failed, trying HLS fallback:", err);
          destroyPlayer();
        }
      }

      // Case 3: Fallback to non-DRM HLS
      if (fallbackHlsUrl) {
        playHls(fallbackHlsUrl);
        return;
      }

      // Last resort: direct src
      video.src = url;
      video.play().catch(() => {});
    });
  }

  playSource(effectiveUrl, effectiveLic, fallbackHls);

  modal.querySelectorAll<HTMLButtonElement>(".quality-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      modal.querySelectorAll(".quality-btn").forEach((b) => {
        (b as HTMLElement).style.background = "var(--sf2)";
        (b as HTMLElement).style.color = "var(--tx)";
      });
      btn.style.background = "var(--ac)";
      btn.style.color = "#fff";
      const qUrl = btn.getAttribute("data-url");
      if (qUrl) playSource(qUrl, licenseUrl);
    });
  });
}

function buildFolderRow(lec: Lecture, onNavigate: (l: Lecture) => void): HTMLElement {
  const row = el("div", "list-row");
  const vcnt = (lec as any).videoCount;
  row.innerHTML = `
    <div class="row-icon folder">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
      </svg>
    </div>
    <div class="row-body">
      <div class="row-title">${esc(lec.name)}</div>
      ${vcnt ? `<div class="row-meta"><span class="row-badge">${vcnt} videos</span></div>` : ""}
    </div>
    <div class="row-arrow">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="9 18 15 12 9 6"/>
      </svg>
    </div>
  `;
  row.addEventListener("click", () => onNavigate(lec));
  return row;
}

function buildRow(lec: Lecture, onPlay: (l: Lecture) => void): HTMLElement {
  const isVid = lec.contentType === 2;
  const isPdf = lec.contentType === 3;
  const dur = formatDuration(lec.duration);
  const row = el("div", "lec-row");

  const typePill = isPdf
    ? `<span class="type-pill d">PDF</span>`
    : `<span class="type-pill v">Video</span>`;

  const statusBadge = lec.originalLocked
    ? `<span class="badge-status unlocked">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M7 11V7a5 5 0 0 1 9.9-1"/><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/></svg>
        Unlocked
      </span>`
    : `<span class="badge-status available">Available</span>`;

  row.innerHTML = `
    <div class="lec-thumb ${isVid ? "v" : "d"}">
      ${
        lec.thumbnailUrl
          ? `<img src="${esc(lec.thumbnailUrl)}" alt="" loading="lazy"/>`
          : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`
      }
      <div class="play-overlay">
        ${
          isPdf
            ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`
            : `<svg width="14" height="14" viewBox="0 0 24 24" fill="white"><polygon points="5 3 19 12 5 21 5 3"/></svg>`
        }
      </div>
    </div>
    <div class="lec-body">
      <div class="lec-title">${esc(lec.name)}</div>
      <div class="lec-meta">
        ${typePill}
        ${dur ? `<span class="dur">${dur}</span>` : ""}
        ${statusBadge}
      </div>
    </div>
    <button class="play-btn" title="${isPdf ? "View PDF document" : "Play lecture"}">
      ${
        isPdf
          ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
          : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none"/></svg>`
      }
    </button>
  `;

  const play = () => onPlay(lec);
  row.querySelector(".play-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    play();
  });
  row.addEventListener("click", play);
  return row;
}

function showToast(msg: string) {
  let t = document.getElementById("lec-toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "lec-toast";
    t.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#1e1e24;color:#fff;padding:10px 18px;border-radius:8px;border:1px solid #333;box-shadow:0 8px 24px rgba(0,0,0,0.5);font-size:13px;z-index:9999;transition:opacity .2s;";
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.opacity = "1";
  setTimeout(() => {
    if (t) t.style.opacity = "0";
  }, 3000);
}

export async function renderLectures(
  courseId: number,
  topicId: number,
  topicName?: string,
  courseName?: string,
  subjectId?: number,
  platform = "next-toppers"
): Promise<HTMLElement> {
  const wrap = el("div", "page");

  const displayCourse = courseName || `Course ${courseId}`;
  const displayTopic = topicName || `Topic ${topicId}`;

  // Header with full URL breadcrumbs
  wrap.appendChild(
    buildHeader(
      () =>
        navigate({
          view: "topics",
          platform: "next-toppers",
          courseId,
          courseName,
          subjectId,
        }),
      [
        { label: "Courses", onClick: () => navigate({ view: "courses", platform: "next-toppers" }) },
        { label: String(courseName || courseId), onClick: () => navigate({ view: "subjects", platform: "next-toppers", courseId, courseName }) },
        ...(subjectId
          ? [
              {
                label: `Subject ${subjectId}`,
                onClick: () =>
                  navigate({
                    view: "topics",
                    platform: "next-toppers",
                    courseId,
                    courseName,
                    subjectId,
                  }),
              },
            ]
          : []),
        { label: topicName || String(topicId), active: true },
      ]
    )
  );

  const body = el("div");
  body.innerHTML = `
    <div class="page-title-bar">
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <h1 id="topic-title">${esc(displayTopic)}</h1>
        <span id="lec-count-pill" style="display:none;" class="row-badge"></span>
      </div>
      <div class="breadcrumb">Next Toppers &rsaquo; ${esc(displayCourse)}</div>
    </div>
    <div class="list-wrap" id="lec-list">${skeletonLecRows(8)}</div>
  `;
  wrap.appendChild(body);
  const listEl = body.querySelector("#lec-list")!;

  // If topicName was not passed (direct URL visit), resolve topic name
  if (!topicName && subjectId) {
    fetchTopics(courseId, subjectId, "next-toppers")
      .then((topics) => {
        const found = topics.find((t: Topic) => t.id === topicId);
        if (found) {
          const h1 = body.querySelector("#topic-title");
          if (h1) h1.textContent = found.name;
        }
      })
      .catch(() => {});
  }

  async function playLec(lec: Lecture) {
    // Student access is valid for 24 hours from successful key-page return.
    // Check this before opening either a lecture or a PDF/note.
    const accessUntil = Number(localStorage.getItem("uvstudyx_access_until") || 0);
    const adminAccess = localStorage.getItem("uvstudyx_admin_access") === "1";
    if (!adminAccess && accessUntil <= Date.now()) {
      localStorage.removeItem("uvstudyx_access_until");
      localStorage.removeItem("uvstudyx_session_token");
      const returnTo = window.location.pathname + window.location.search + window.location.hash;
      // Use an absolute root URL so nested batch/lecture routes always reach the key page.
      window.location.assign("/key.html?next=" + encodeURIComponent(returnTo));
      return;
    }

    if (lec.contentType === 3 || lec.contentType === 1) {
      openPdfViewer(lec, courseId);
      return;
    }

    // YouTube video handling
    if ((lec as any).isYouTube && lec.videoUrl) {
      openPlayer(lec.name, lec.videoUrl, lec.bitrateUrls);
      return;
    }

    // If lecture has a vdcId, always unlock the fresh .m3u8 stream!
    if (lec.vdcId) {
      const overlay = el(
        "div",
        "global-loading",
        `${spinner(36)}<span style="font-weight:600; font-size:14px; letter-spacing:-.2px;">Unlocking HD video stream…</span>`
      );
      document.body.appendChild(overlay);
      try {
        const streamInfo = await fetchVideoStream(lec.vdcId, "next-toppers");
        const playUrl = streamInfo.directUrl || streamInfo.url;
        lec.videoUrl = playUrl;
        document.body.removeChild(overlay);
        openPlayer(lec.name, streamInfo, streamInfo.bitrates);
      } catch (e: any) {
        document.body.removeChild(overlay);
        showToast("Stream not available for this lecture: " + (e?.message || e));
      }
      return;
    }

    // Direct playable stream URL (.m3u8, .mpd, .mp4)
    if (lec.videoUrl && !lec.videoUrl.includes("/download/")) {
      openPlayer(lec.name, lec.videoUrl, lec.bitrateUrls);
      return;
    }

    showToast("No stream available for this lecture.");
  }

  try {
    const lectures = await fetchLectures(courseId, topicId, subjectId, "next-toppers");
    if (!lectures.length) {
      listEl.innerHTML = `<div class="empty"><div style="font-size:2rem;margin-bottom:8px;">🎬</div>No lectures found in this topic</div>`;
      return wrap;
    }
    listEl.innerHTML = "";

    const countPill = body.querySelector<HTMLElement>("#lec-count-pill");
    if (countPill) {
      countPill.textContent = `${lectures.length} ${lectures.length === 1 ? "lecture" : "lectures"}`;
      countPill.style.display = "inline-block";
    }

    lectures.forEach((l: any) => {
      if (l.contentType === 0) {
        listEl.appendChild(buildFolderRow(l, (folder) => {
          navigate({
            view: "lectures",
            platform: "next-toppers",
            courseId,
            courseName,
            subjectId,
            topicId: folder.id,
            topicName: folder.name,
          });
        }));
      } else {
        listEl.appendChild(buildRow(l, playLec));
      }
    });
  } catch (e) {
    listEl.innerHTML = `<div class="error-box">Failed to load lectures.<br/><small>${esc(String(e))}</small></div>`;
  }
  return wrap;
}
