import { el, esc, chevron, skeletonListRows } from "../utils";
import { navigate } from "../store";
import { fetchSubjects, fetchCourses } from "../api";
import { buildHeader } from "./header";
import type { Subject } from "../types";

export async function renderSubjects(
  courseId: number,
  courseName?: string,
  platform = "next-toppers"
): Promise<HTMLElement> {
  const wrap = el("div", "page");

  const displayName = courseName || `Course ${courseId}`;
  const platName = "Next Toppers";

  // Header with breadcrumbs
  wrap.appendChild(
    buildHeader(() => navigate({ view: "courses", platform: "next-toppers" }), [
      { label: "Courses", onClick: () => navigate({ view: "courses", platform: "next-toppers" }) },
      { label: String(courseName || courseId), active: true },
    ])
  );

  const body = el("div");
  body.innerHTML = `
    <div class="page-title-bar">
      <h1 id="course-title">${esc(displayName)}</h1>
      <div class="breadcrumb">Next Toppers &rsaquo; Subjects &amp; Folders</div>
    </div>
    <div class="list-wrap" id="list">${skeletonListRows(6)}</div>
  `;
  wrap.appendChild(body);
  const list = body.querySelector("#list")!;

  // If courseName is not provided (e.g. direct URL visit), resolve course name
  if (!courseName) {
    fetchCourses("next-toppers")
      .then((courses) => {
        const found = courses.find((c) => c.id === courseId);
        if (found) {
          const h1 = body.querySelector("#course-title");
          if (h1) h1.textContent = found.name;
        }
      })
      .catch(() => {});
  }

  try {
    const subjects = await fetchSubjects(courseId, "next-toppers");
    if (!subjects.length) {
      list.innerHTML = `<div class="empty"><div style="font-size:2rem;margin-bottom:8px;">📚</div>No subjects found in this course</div>`;
      return wrap;
    }
    list.innerHTML = "";
    subjects.forEach((s: Subject) => {
      const row = el("div", "list-row");
      row.innerHTML = `
        <div class="row-icon book">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
          </svg>
        </div>
        <div class="row-body">
          <div class="row-title">${esc(s.name)}</div>
          ${s.videoCount ? `<div class="row-meta"><span class="row-badge">${s.videoCount} videos</span></div>` : ""}
        </div>
        <div class="row-arrow">${chevron()}</div>
      `;
      row.addEventListener("click", () =>
        navigate({
          view: "topics",
          platform: "next-toppers",
          courseId,
          courseName: body.querySelector("#course-title")?.textContent || courseName,
          subjectId: s.id,
          subjectName: s.name,
        })
      );
      list.appendChild(row);
    });
  } catch (e) {
    list.innerHTML = `<div class="error-box">Failed to load subjects.<br/><small>${esc(String(e))}</small></div>`;
  }
  return wrap;
}
