import { el, esc, skeletonCourseGrid } from "../utils";
import { navigate, liked, toggleLike } from "../store";
import { fetchCourses } from "../api";
import { buildHeader } from "./header";
import type { Course } from "../types";

const heartFill = () =>
  `<svg width="17" height="17" viewBox="0 0 24 24" fill="#ef4444" stroke="#ef4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
const heartEmpty = () =>
  `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;

function buildCard(c: Course, platform = "next-toppers"): HTMLElement {
  const isLiked = liked.has(c.id);
  const card = el("div", "course-card");
  card.innerHTML = `
    <div class="c-thumb">
      ${
        c.imageUrl
          ? `<img src="${esc(c.imageUrl)}" alt="${esc(c.name)}" loading="lazy"/>`
          : `<div class="c-thumb-placeholder"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg></div>`
      }
      <button class="like-btn${isLiked ? " liked" : ""}" data-id="${c.id}" title="${isLiked ? "Unlike" : "Like"}">${
    isLiked ? heartFill() : heartEmpty()
  }</button>
    </div>
    <div class="c-body">
      <div class="c-name">${esc(c.name)}</div>
      ${
        c.finalPrice || c.price
          ? `<div class="c-price-row">
              <span class="c-price">₹${c.finalPrice ?? c.price}</span>
              ${
                c.finalPrice && c.price && c.finalPrice < c.price
                  ? `<span class="c-mrp">₹${c.price}</span>`
                  : ""
              }
            </div>`
          : ""
      }
      <div class="parmar-view-link">Explore course <span aria-hidden="true">→</span></div>
    </div>
  `;

  card.querySelector<HTMLButtonElement>(".like-btn")!.addEventListener("click", (e) => {
    e.stopPropagation();
    const now = toggleLike(c.id);
    const btn = card.querySelector<HTMLButtonElement>(".like-btn")!;
    btn.innerHTML = now ? heartFill() : heartEmpty();
    now ? btn.classList.add("liked") : btn.classList.remove("liked");
  });

  card.addEventListener("click", () =>
    navigate({ view: "subjects", platform: "next-toppers", courseId: c.id, courseName: c.name })
  );
  return card;
}

export async function renderCourses(platform = "next-toppers"): Promise<HTMLElement> {
  const wrap = el("div", "page");

  wrap.appendChild(
    buildHeader(undefined, [{ label: "UVstudyX", active: true }])
  );

  const body = el("div");
  body.innerHTML = `
    <div class="page-title-bar" style="display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap;">
      <div>
        <h1>UVstudyX Courses</h1>
        <div class="breadcrumb">IOQM, Olympiads, CBSE &amp; Crash Courses</div>
      </div>
    </div>

    <div class="search-wrap">
      <div class="search-box-inner">
        <svg class="search-icon-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        <input class="search-input" id="search" type="search" placeholder="Search courses..." />
      </div>
    </div>
    <div class="courses-grid" id="grid">
      ${skeletonCourseGrid(8)}
    </div>
  `;
  wrap.appendChild(body);

  const grid = body.querySelector<HTMLDivElement>("#grid")!;
  const search = body.querySelector<HTMLInputElement>("#search")!;
  let all: Course[] = [];

  const render = (list: Course[]) => {
    if (!list.length) {
      grid.innerHTML = `<div class="empty" style="grid-column: 1/-1;"><div style="font-size:2rem;margin-bottom:8px;">🔍</div>No courses found</div>`;
      return;
    }
    grid.innerHTML = "";
    list.forEach((c) => grid.appendChild(buildCard(c, "next-toppers")));
  };

  const applyFilters = () => {
    const q = search.value.toLowerCase().trim();
    render(all.filter((c) => !q || c.name.toLowerCase().includes(q)));
  };
  search.addEventListener("input", applyFilters);

  const loadCourses = async () => {
    grid.innerHTML = skeletonCourseGrid(8);
    try {
      all = await fetchCourses("next-toppers");
      all.sort((a, b) => (liked.has(b.id) ? 1 : 0) - (liked.has(a.id) ? 1 : 0));
      render(all);
    } catch (e) {
      grid.innerHTML = `<div class="error-box" style="grid-column: 1/-1;">Unable to load courses right now.<br/><small>${esc(
        String(e)
      )}</small></div>`;
    }
  };

  await loadCourses();
  return wrap;
}
