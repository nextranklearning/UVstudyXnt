import "./theme"; // apply saved theme before first paint
import "./style.css";
import { onNavChange, navigate, navState } from "./store";
import { renderCourses } from "./views/courses";
import { renderSubjects } from "./views/subjects";
import { renderTopics } from "./views/topics";
import { renderLectures } from "./views/lectures";
import type { NavState } from "./types";

const app = document.getElementById("app")!;

async function route(state: NavState) {
  app.innerHTML = "";
  try {
    switch (state.view) {
      case "home":
      case "courses":
        app.appendChild(await renderCourses("next-toppers"));
        break;

      case "subjects":
        app.appendChild(await renderSubjects(state.courseId!, state.courseName, "next-toppers"));
        break;

      case "topics":
        app.appendChild(
          await renderTopics(
            state.courseId!,
            state.subjectId!,
            state.subjectName,
            state.courseName,
            "next-toppers"
          )
        );
        break;

      case "lectures":
        app.appendChild(
          await renderLectures(
            state.courseId!,
            state.topicId!,
            state.topicName,
            state.courseName,
            state.subjectId,
            "next-toppers"
          )
        );
        break;

      default:
        navigate({ view: "courses", platform: "next-toppers" }, true);
    }
  } catch (e) {
    app.innerHTML = `<div style="padding:40px;color:var(--red)">Navigation error: ${e}</div>`;
  }
}

onNavChange((s) => route(s));
route(navState);

// Telegram Popup initialization
function initTelegramPopup() {
  const popup = document.getElementById("tgPopup");
  const closeBtn = document.getElementById("closePopup");
  const joinBtn = document.getElementById("joinBtn");

  if (!popup) return;

  const close = () => {
    popup.classList.remove("active");
  };

  closeBtn?.addEventListener("click", close);

  // Close when clicking outside modal box
  popup.addEventListener("click", (e) => {
    if (e.target === popup) close();
  });

  // Clicking join opens link and closes popup
  joinBtn?.addEventListener("click", () => {
    setTimeout(close, 500);
  });
}

initTelegramPopup();
