import type { NavState } from "./types";

const LS_LIKED = "cwv-liked";

export const liked = new Set<number>(
  (() => {
    try {
      return JSON.parse(localStorage.getItem(LS_LIKED) ?? "[]");
    } catch {
      return [];
    }
  })()
);

export function toggleLike(id: number): boolean {
  if (liked.has(id)) liked.delete(id);
  else liked.add(id);
  try {
    localStorage.setItem(LS_LIKED, JSON.stringify([...liked]));
  } catch {}
  return liked.has(id);
}

// Convert state object to a canonical URL path (e.g., /next-toppers/46374/1905/440807)
export function stateToUrl(s: NavState): string {
  const p = (s.platform || "next-toppers").toLowerCase();
  switch (s.view) {
    case "home":
    case "courses":
      return "/";
    case "subjects":
      return `/${p}/${s.courseId}`;
    case "topics":
      return `/${p}/${s.courseId}/${s.subjectId}`;
    case "lectures":
      return `/${p}/${s.courseId}/${s.subjectId}/${s.topicId}`;
    default:
      return "/";
  }
}

// Parse pathname from window.location into a NavState
export function urlToState(path: string): NavState {
  const clean = path.split("?")[0].replace(/^\/+|\/+$/g, "");
  if (!clean) {
    return { view: "courses", platform: "next-toppers" };
  }
  const parts = clean.split("/");
  const platform = "next-toppers";

  if (parts.length === 1 && (parts[0] === "next-toppers" || parts[0] === "courses")) {
    return { view: "courses", platform };
  }

  // Handle /courseId or /next-toppers/courseId
  let courseId = Number(parts[0]);
  let subIdx = 1;
  let topIdx = 2;
  if (isNaN(courseId) && parts.length > 1) {
    courseId = Number(parts[1]);
    subIdx = 2;
    topIdx = 3;
  }

  if (!isNaN(courseId)) {
    if (parts.length <= subIdx) {
      return { view: "subjects", platform, courseId };
    }
    const subjectId = Number(parts[subIdx]);
    if (!isNaN(subjectId)) {
      if (parts.length <= topIdx) {
        return { view: "topics", platform, courseId, subjectId };
      }
      const topicId = Number(parts[topIdx]);
      if (!isNaN(topicId)) {
        return { view: "lectures", platform, courseId, subjectId, topicId };
      }
    }
  }

  return { view: "courses", platform: "next-toppers" };
}

// Initial state parsed from current window location
export let navState: NavState = urlToState(window.location.pathname);

type Listener = (s: NavState) => void;
const listeners = new Set<Listener>();

export function onNavChange(fn: Listener) {
  listeners.add(fn);
}

export function navigate(state: NavState, replace = false) {
  navState = state;
  const url = stateToUrl(state);
  if (replace) {
    window.history.replaceState(state, "", url);
  } else {
    window.history.pushState(state, "", url);
  }
  listeners.forEach((fn) => fn(state));
}

// Browser back/forward navigation
window.addEventListener("popstate", (e) => {
  const state: NavState = (e.state as NavState) || urlToState(window.location.pathname);
  navState = state;
  listeners.forEach((fn) => fn(state));
});
