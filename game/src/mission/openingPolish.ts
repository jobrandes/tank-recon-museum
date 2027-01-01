import * as THREE from "three";

export const LOADING_STORY_LINE =
  "A courier left Farmhouse HQ last night with the route for tonight's tanks — and never arrived.";

export const MILLER_BINO_LINE =
  "Before you step out, raise your binoculars and glass the valley.";

export function isDeveloperMode(): boolean {
  try {
    if (import.meta.env.DEV) return true;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("dev") === "1" || params.get("debug") === "1";
    }
  } catch {
    // ignore
  }
  return false;
}

export function applyDevOnlyUnlockButton(btn: HTMLElement | null): void {
  if (!btn) return;
  const allowed = isDeveloperMode();
  btn.classList.toggle("hidden", !allowed);
  btn.setAttribute("aria-hidden", String(!allowed));
}

export interface BinoLessonController {
  startLesson: (touchUi: boolean) => void;
  markUsed: () => void;
  isActive: () => boolean;
  syncTouchMode: (touchUi: boolean) => void;
  destroy: () => void;
}

/**
 * Guides the player to raise binoculars after Lt. Miller's opening briefing.
 * Teaches the desktop [B] key or highlights the touch binoculars button until used once.
 */
export function createBinoLesson(touchBinoBtn: HTMLElement | null): BinoLessonController {
  let active = false;
  let completed = false;
  let currentTouch = false;
  let dismissTimer: number | null = null;

  const clearTimer = () => {
    if (dismissTimer !== null) {
      window.clearTimeout(dismissTimer);
      dismissTimer = null;
    }
  };

  const banner = document.createElement("div");
  banner.id = "bino-lesson-hint";
  banner.className = "bino-lesson-hint hidden";
  banner.setAttribute("role", "status");
  banner.setAttribute("aria-live", "polite");
  document.body.appendChild(banner);

  const render = () => {
    if (!active || completed) {
      banner.classList.add("hidden");
      touchBinoBtn?.classList.remove("bino-lesson-pulse");
      return;
    }
    banner.classList.remove("hidden");
    if (currentTouch) {
      banner.innerHTML =
        `<span class="bino-lesson-kicker">LT. MILLER</span>` +
        `<span>Tap <strong>Bino</strong> to scan the valley</span>`;
      touchBinoBtn?.classList.add("bino-lesson-pulse");
    } else {
      banner.innerHTML =
        `<span class="bino-lesson-kicker">LT. MILLER</span>` +
        `<span>Press <kbd>B</kbd> to look through binoculars</span>`;
      touchBinoBtn?.classList.remove("bino-lesson-pulse");
    }
  };

  return {
    startLesson(touchUi: boolean) {
      if (completed) return;
      currentTouch = touchUi;
      active = true;
      render();
      clearTimer();
      // Drop the binocular hint automatically after 20 seconds if ignored
      dismissTimer = window.setTimeout(() => {
        completed = true;
        active = false;
        dismissTimer = null;
        render();
      }, 20_000);
    },
    markUsed() {
      if (completed && !active) return;
      clearTimer();
      completed = true;
      active = false;
      render();
    },
    isActive() {
      return active && !completed;
    },
    syncTouchMode(touchUi: boolean) {
      currentTouch = touchUi;
      render();
    },
    destroy() {
      clearTimer();
      banner.remove();
      touchBinoBtn?.classList.remove("bino-lesson-pulse");
    },
  };
}

export interface OverheadNpcLabel {
  update: (
    camera: THREE.Camera,
    worldPos: THREE.Vector3 | null,
    visible: boolean,
    viewportW: number,
    viewportH: number
  ) => void;
  destroy: () => void;
}

/**
 * Crisp screen-space name plate floating above Lt. Miller so he is immediately
 * recognizable in the opening frame.
 */
export function createOverheadNpcLabel(
  text: string,
  subtext?: string
): OverheadNpcLabel {
  const el = document.createElement("div");
  el.className = "npc-overhead-label hidden";
  el.setAttribute("aria-hidden", "true");
  const main = document.createElement("span");
  main.className = "npc-overhead-name";
  main.textContent = text;
  el.appendChild(main);
  if (subtext) {
    const sub = document.createElement("span");
    sub.className = "npc-overhead-role";
    sub.textContent = subtext;
    el.appendChild(sub);
  }
  document.body.appendChild(el);

  const projected = new THREE.Vector3();

  return {
    update(camera, worldPos, visible, viewportW, viewportH) {
      if (!visible || !worldPos) {
        el.classList.add("hidden");
        return;
      }
      const dist = camera.position.distanceTo(worldPos);
      if (dist > 48 || dist < 1.2) {
        el.classList.add("hidden");
        return;
      }
      projected.copy(worldPos);
      projected.y += 2.28;
      projected.project(camera);
      if (projected.z < -1 || projected.z > 1) {
        el.classList.add("hidden");
        return;
      }
      const sx = (projected.x * 0.5 + 0.5) * viewportW;
      const sy = (-projected.y * 0.5 + 0.5) * viewportH;
      if (sx < -40 || sx > viewportW + 40 || sy < -40 || sy > viewportH + 40) {
        el.classList.add("hidden");
        return;
      }
      const opacity = THREE.MathUtils.clamp(1 - (dist - 22) / 26, 0.35, 1);
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = opacity.toFixed(2);
      el.classList.remove("hidden");
    },
    destroy() {
      el.remove();
    },
  };
}
