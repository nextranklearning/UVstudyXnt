export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  innerHTML?: string
): HTMLElementTagNameMap[K] {
  const elem = document.createElement(tag);
  if (className) elem.className = className;
  if (innerHTML !== undefined) elem.innerHTML = innerHTML;
  return elem;
}

export function esc(str: unknown): string {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function chevron(): string {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;
}

export function spinner(size: number = 24): string {
  return `<svg class="spinner-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation: spin 0.8s linear infinite;"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10"/></svg>`;
}

export function formatDuration(duration?: number | string): string {
  if (!duration && duration !== 0) return "";
  if (typeof duration === "string") {
    // If it's already "01:20:10" or "45:00"
    if (duration.includes(":")) return duration;
    const parsed = parseFloat(duration);
    if (isNaN(parsed)) return duration;
    duration = parsed;
  }
  const totalSeconds = Math.round(duration);
  if (totalSeconds <= 0) return "";

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds > 0 ? `${seconds}s` : ""}`.trim();
  }
  return `${seconds}s`;
}

export function skeletonCourseGrid(count: number = 8): string {
  return Array.from({ length: count })
    .map(
      () => `
    <div class="course-card skeleton-card">
      <div class="c-thumb sk-box"></div>
      <div class="c-body">
        <div class="sk-line sk-title"></div>
        <div class="sk-line sk-subtitle"></div>
      </div>
    </div>`
    )
    .join("");
}

export function skeletonListRows(count: number = 6): string {
  return Array.from({ length: count })
    .map(
      () => `
    <div class="list-row skeleton-row">
      <div class="row-icon sk-box"></div>
      <div class="row-body">
        <div class="sk-line sk-title"></div>
        <div class="sk-line sk-subtitle"></div>
      </div>
      <div class="row-arrow"></div>
    </div>`
    )
    .join("");
}

export function skeletonLecRows(count: number = 8): string {
  return Array.from({ length: count })
    .map(
      () => `
    <div class="lec-row skeleton-row">
      <div class="lec-thumb sk-box"></div>
      <div class="lec-body">
        <div class="sk-line sk-title"></div>
        <div class="sk-line sk-subtitle"></div>
      </div>
    </div>`
    )
    .join("");
}
