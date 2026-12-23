import { toggleTheme, getTheme } from "../theme";
import { navigate } from "../store";

const moonIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
const sunIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
const backArrow = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`;
const logoutIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`;

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
  active?: boolean;
}

/**
 * Build sticky <header> element with URL path breadcrumbs.
 * @param onBack  Pass a function to show back button.
 * @param breadcrumbs Array of { label, onClick, active } segments to render.
 */
export function buildHeader(onBack?: () => void, breadcrumbs?: BreadcrumbItem[]): HTMLElement {
  const hdr = document.createElement("header");
  hdr.className = "app-header";

  // Back button (only when onBack provided)
  if (onBack) {
    const btn = document.createElement("button");
    btn.className = "btn-back";
    btn.title = "Go back";
    btn.innerHTML = backArrow;
    btn.addEventListener("click", onBack);
    hdr.appendChild(btn);
  }

  // Brand Logo
  const brand = document.createElement("div");
  brand.className = "brand";
  brand.style.cursor = "pointer";
  brand.innerHTML = `
    <img src="https://i.ibb.co/spJRzCs8/uvstudyx-logo.png" alt="UVstudyX" class="brand-logo" style="object-fit:contain;width:42px;height:42px;" onerror="this.src='/logo.jpg'" />
    <span class="brand-name">𝑼𝑽ꜱᴛᴜᴅʏ𝑿</span>
  `;
  brand.addEventListener("click", () => navigate({ view: "courses", platform: "next-toppers" }));
  hdr.appendChild(brand);

  // Breadcrumbs (URL / route indicator)
  if (breadcrumbs && breadcrumbs.length > 0) {
    const bcWrap = document.createElement("nav");
    bcWrap.className = "header-breadcrumbs";
    bcWrap.setAttribute("aria-label", "Breadcrumb");

    breadcrumbs.forEach((item) => {
      const sep = document.createElement("span");
      sep.className = "bc-sep";
      sep.textContent = "/";
      bcWrap.appendChild(sep);

      const span = document.createElement("a");
      span.className = `bc-item${item.active ? " active" : ""}`;
      span.textContent = item.label;
      if (item.onClick && !item.active) {
        span.addEventListener("click", (e) => {
          e.preventDefault();
          item.onClick!();
        });
      }
      bcWrap.appendChild(span);
    });

    hdr.appendChild(bcWrap);
  }

  // Spacer
  const spacer = document.createElement("div");
  spacer.style.flex = "1";
  hdr.appendChild(spacer);

  // Theme toggle button
  const themeBtn = document.createElement("button");
  themeBtn.className = "btn-theme";
  themeBtn.title = "Toggle light / dark mode";

  const updateIcon = () => {
    themeBtn.innerHTML = getTheme() === "dark" ? sunIcon : moonIcon;
    themeBtn.setAttribute("aria-label", getTheme() === "dark" ? "Switch to light mode" : "Switch to dark mode");
  };
  updateIcon();

  themeBtn.addEventListener("click", () => {
    toggleTheme();
    updateIcon();
  });

  hdr.appendChild(themeBtn);

  // Logout button (clears cache & redirects to key gate)
  const logoutBtn = document.createElement("button");
  logoutBtn.className = "btn-theme";
  logoutBtn.style.marginLeft = "8px";
  logoutBtn.title = "Clear cache & Logout";
  logoutBtn.innerHTML = logoutIcon;
  logoutBtn.setAttribute("aria-label", "Clear cache and logout");
  logoutBtn.addEventListener("click", () => {
    try {
      localStorage.clear();
    } catch {}
    location.href = "./key.html";
  });
  hdr.appendChild(logoutBtn);

  return hdr;
}
