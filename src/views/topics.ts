import { el, esc, chevron, skeletonListRows } from "../utils";
import { navigate } from "../store";
import { fetchTopics, fetchSubjects } from "../api";
import { buildHeader } from "./header";
import type { Topic, Subject } from "../types";

export async function renderTopics(
  courseId: number,
  subjectId: number,
  subjectName?: string,
  courseName?: string,
  platform = "next-toppers"
): Promise<HTMLElement> {
  const wrap = el("div", "page");

  const displayCourse = courseName || `Course ${courseId}`;
  const displaySubject = subjectName || `Subject ${subjectId}`;

  // Header with full breadcrumb path
  wrap.appendChild(
    buildHeader(() => navigate({ view: "subjects", platform: "next-toppers", courseId, courseName }), [
      { label: "Courses", onClick: () => navigate({ view: "courses", platform: "next-toppers" }) },
      { label: String(courseName || courseId), onClick: () => navigate({ view: "subjects", platform: "next-toppers", courseId, courseName }) },
      { label: subjectName || String(subjectId), active: true },
    ])
  );

  const body = el("div");
  body.innerHTML = `
    <div class="page-title-bar">
      <h1 id="subject-title">${esc(displaySubject)}</h1>
      <div class="breadcrumb">Next Toppers &rsaquo; ${esc(displayCourse)} &rsaquo; Topics</div>
    </div>
    <div class="list-wrap" id="list">${skeletonListRows(6)}</div>
  `;
  wrap.appendChild(body);
  const list = body.querySelector("#list")!;

  // If subjectName was not passed (direct URL visit), resolve subject name
  if (!subjectName) {
    fetchSubjects(courseId, "next-toppers")
      .then((subs) => {
        const found = subs.find((s: Subject) => s.id === subjectId);
        if (found) {
          const h1 = body.querySelector("#subject-title");
          if (h1) h1.textContent = found.name;
        }
      })
      .catch(() => {});
  }

  try {
    const topics = await fetchTopics(courseId, subjectId, "next-toppers");
    if (!topics.length) {
      list.innerHTML = `<div class="empty"><div style="font-size:2rem;margin-bottom:8px;">📂</div>No topics found in this subject</div>`;
      return wrap;
    }
    list.innerHTML = "";
    topics.forEach((t: Topic) => {
      const isFolder = !(t as any).isLeaf;
      const row = el("div", "list-row");
      row.innerHTML = `
        <div class="row-icon ${isFolder ? "folder" : "video"}">
          ${
            isFolder
              ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`
              : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`
          }
        </div>
        <div class="row-body">
          <div class="row-title">${esc(t.name)}</div>
          ${t.videoCount ? `<div class="row-meta"><span class="row-badge">${t.videoCount} ${isFolder ? "items" : "lectures"}</span></div>` : ""}
        </div>
        <div class="row-arrow">${chevron()}</div>
      `;
      row.addEventListener("click", () => {
        if (isFolder) {
          // Folder-of-folders: drill into next topics level
          navigate({
            view: "topics",
            platform: "next-toppers",
            courseId,
            courseName,
            subjectId: t.id,
            subjectName: t.name,
          });
        } else {
          // Leaf folder (contains files): go to lectures
          navigate({
            view: "lectures",
            platform: "next-toppers",
            courseId,
            courseName,
            subjectId: t.id,
            subjectName: body.querySelector("#subject-title")?.textContent || t.name,
            topicId: t.id,
            topicName: t.name,
          });
        }
      });
      list.appendChild(row);
    });
  } catch (e) {
    list.innerHTML = `<div class="error-box">Failed to load topics.<br/><small>${esc(String(e))}</small></div>`;
  }
  return wrap;
}
