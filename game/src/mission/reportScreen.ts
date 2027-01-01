import {
  clearStoryFlags,
  hasStoryFlag,
  setStoryFlag,
  type SavedProgress,
} from "../data/saveStore";
import { PHASE3_ENDING_FLAGS } from "../data/phase3Dialogue";

export type BridgeStatement = "class24" | "hold" | "fine";
export type BridgeConfirmation = "CONFIRMED" | "UNCONFIRMED";
export type AuvrayDecision = "omit" | "name";

export interface ReportSubmission {
  bridge: BridgeStatement;
  status: BridgeConfirmation;
  auvray: AuvrayDecision;
  endingFlag: string;
  dawnState: "trucks_wait" | "column_hold" | "sherman_creek";
}

export interface ReportScreenController {
  open: (progress: SavedProgress, onSigned: (result: ReportSubmission) => void) => void;
  close: () => void;
  isOpen: () => boolean;
}

/**
 * Structured field report screen with Lt. Arthur Miller (Step 6):
 * - Player chooses bridge statement, marks CONFIRMED or UNCONFIRMED,
 *   and decides whether to name Auvray.
 * - Ends the scene immediately on Sign without revealing the outcome.
 */
export function createReportScreen(): ReportScreenController {
  const backdrop = document.createElement("div");
  backdrop.id = "report-screen-modal";
  backdrop.className = "modal-backdrop hidden";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-label", "Field Report to Lt. Miller");

  backdrop.innerHTML = `
    <div class="modal-card report-card">
      <div class="modal-header">
        <div>
          <span class="eyebrow">FARMHOUSE HQ &bull; LT. ARTHUR MILLER</span>
          <h2>Field Routing Report</h2>
        </div>
        <button id="report-close-btn" class="icon-btn large" title="Close">✕</button>
      </div>
      <p class="report-lead">Record what you are willing to sign your name to. Once filed, the column acts on it at dawn.</p>
      <p id="report-miller-note" class="report-lead hidden" style="color:#f1c764;border-left:3px solid #d4a853;padding-left:0.65rem;">“Where is Frye? I can't stamp anything CONFIRMED without the courier here at HQ.”</p>

      <div class="report-section">
        <span class="report-label">1. East Timber Bridge</span>
        <div class="report-options" data-group="bridge">
          <button type="button" class="report-opt" data-bridge="class24">
            <strong>Class 24 — Trucks Only</strong>
            <span>East abutment undercut. No Shermans.</span>
          </button>
          <button type="button" class="report-opt" data-bridge="hold">
            <strong>Hold the Column</strong>
            <span>Cannot verify bridge load today.</span>
          </button>
          <button type="button" class="report-opt" data-bridge="fine">
            <strong>Clear — Yesterday's Map</strong>
            <span>East road remains suitable for armor.</span>
          </button>
        </div>
      </div>

      <div class="report-section">
        <span class="report-label">2. Verification Stamp</span>
        <div class="report-stamp-row">
          <button type="button" class="report-stamp-btn" data-status="CONFIRMED">CONFIRMED</button>
          <button type="button" class="report-stamp-btn" data-status="UNCONFIRMED">UNCONFIRMED</button>
        </div>
      </div>

      <div id="report-auvray-section" class="report-section">
        <span class="report-label">3. Village Source (Auvray)</span>
        <div class="report-options" data-group="auvray">
          <button type="button" class="report-opt" data-auvray="omit">
            <strong>Leave Unnamed</strong>
            <span>Record only “local assistance.”</span>
          </button>
          <button type="button" class="report-opt" data-auvray="name">
            <strong>Name Auvray</strong>
            <span>Record the café contact for follow-up.</span>
          </button>
        </div>
      </div>

      <div class="report-footer">
        <button type="button" id="report-sign-btn" class="action-btn" disabled>Sign &amp; File Report</button>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const closeBtn = backdrop.querySelector("#report-close-btn") as HTMLButtonElement;
  const signBtn = backdrop.querySelector("#report-sign-btn") as HTMLButtonElement;
  const millerNoteEl = backdrop.querySelector("#report-miller-note") as HTMLParagraphElement;
  const auvraySection = backdrop.querySelector("#report-auvray-section") as HTMLDivElement;
  const bridgeBtns = Array.from(backdrop.querySelectorAll<HTMLButtonElement>("[data-bridge]"));
  const statusBtns = Array.from(backdrop.querySelectorAll<HTMLButtonElement>("[data-status]"));
  const auvrayBtns = Array.from(backdrop.querySelectorAll<HTMLButtonElement>("[data-auvray]"));

  let selectedBridge: BridgeStatement | null = null;
  let selectedStatus: BridgeConfirmation | null = null;
  let selectedAuvray: AuvrayDecision | null = null;
  let auvrayRequired = false;
  let activeProgress: SavedProgress | null = null;
  let activeCallback: ((result: ReportSubmission) => void) | null = null;

  const syncSelectionUI = () => {
    for (const b of bridgeBtns) {
      b.classList.toggle("selected", b.dataset.bridge === selectedBridge);
    }
    for (const s of statusBtns) {
      s.classList.toggle("selected", s.dataset.status === selectedStatus);
    }
    for (const a of auvrayBtns) {
      a.classList.toggle("selected", a.dataset.auvray === selectedAuvray);
    }
    const ready =
      selectedBridge !== null &&
      selectedStatus !== null &&
      (!auvrayRequired || selectedAuvray !== null);
    signBtn.disabled = !ready;
  };

  for (const b of bridgeBtns) {
    b.addEventListener("click", () => {
      if (b.disabled) return;
      selectedBridge = b.dataset.bridge as BridgeStatement;
      syncSelectionUI();
    });
  }
  for (const s of statusBtns) {
    s.addEventListener("click", () => {
      if (s.disabled) return;
      selectedStatus = s.dataset.status as BridgeConfirmation;
      syncSelectionUI();
    });
  }
  for (const a of auvrayBtns) {
    a.addEventListener("click", () => {
      selectedAuvray = a.dataset.auvray as AuvrayDecision;
      syncSelectionUI();
    });
  }

  const close = () => {
    backdrop.classList.add("hidden");
  };

  closeBtn.addEventListener("click", close);

  signBtn.addEventListener("click", () => {
    if (!activeProgress || !activeCallback) {
      close();
      return;
    }
    if (selectedBridge === null || selectedStatus === null) return;
    if (auvrayRequired && selectedAuvray === null) return;

    const finalAuvray: AuvrayDecision = auvrayRequired ? (selectedAuvray ?? "omit") : "omit";

    // Determine ending & permanent dawn state (CONFIRMED vs UNCONFIRMED changes EVERY answer!)
    let endingFlag = "md.ending.hold";
    let dawnState: "trucks_wait" | "column_hold" | "sherman_creek" = "column_hold";

    if (selectedBridge === "class24") {
      if (selectedStatus === "CONFIRMED") {
        endingFlag = finalAuvray === "name" ? "md.ending.name" : "md.ending.whole";
        dawnState = "trucks_wait";
      } else {
        endingFlag = "md.ending.hold";
        dawnState = "column_hold";
      }
    } else if (selectedBridge === "hold") {
      if (selectedStatus === "CONFIRMED") {
        endingFlag = "md.ending.hold";
        dawnState = "column_hold";
      } else {
        // Command overrides an unconfirmed hold and rolls on yesterday's map
        endingFlag = "md.ending.yesterday";
        dawnState = "sherman_creek";
      }
    } else {
      // "fine"
      if (selectedStatus === "CONFIRMED") {
        endingFlag = "md.ending.yesterday";
        dawnState = "sherman_creek";
      } else {
        // Miller holds an unconfirmed "clear" rather than risking armor
        endingFlag = "md.ending.hold";
        dawnState = "column_hold";
      }
    }

    clearStoryFlags(activeProgress, [
      ...PHASE3_ENDING_FLAGS,
      "md.dawn.trucks_wait",
      "md.dawn.column_hold",
      "md.dawn.sherman_creek",
    ]);
    setStoryFlag(activeProgress, "md.complete");
    setStoryFlag(activeProgress, "md.report.signed");
    setStoryFlag(activeProgress, endingFlag);
    setStoryFlag(activeProgress, `md.dawn.${dawnState}`);
    if (finalAuvray === "name") {
      setStoryFlag(activeProgress, "md.auvray.exposed");
    }
    if (!hasStoryFlag(activeProgress, "md.frye.at_hq")) {
      setStoryFlag(activeProgress, "md.frye.abandoned");
    }

    const cb = activeCallback;
    close();
    cb({
      bridge: selectedBridge,
      status: selectedStatus,
      auvray: finalAuvray,
      endingFlag,
      dawnState,
    });
  });

  return {
    open(progress, onSigned) {
      activeProgress = progress;
      activeCallback = onSigned;

      const fryeAtHq = hasStoryFlag(progress, "md.frye.at_hq");
      const hasDispatch = hasStoryFlag(progress, "md.dispatch.read");
      auvrayRequired = hasStoryFlag(progress, "md.auvray.contact");
      auvraySection.classList.toggle("hidden", !auvrayRequired);
      millerNoteEl.classList.toggle("hidden", fryeAtHq);
      const confirmedBtn = statusBtns.find((s) => s.dataset.status === "CONFIRMED");
      if (confirmedBtn) {
        confirmedBtn.disabled = !fryeAtHq;
        confirmedBtn.classList.toggle("disabled", !fryeAtHq);
      }
      const class24Btn = bridgeBtns.find((b) => b.dataset.bridge === "class24");
      if (class24Btn) {
        class24Btn.disabled = !hasDispatch;
        class24Btn.classList.toggle("disabled", !hasDispatch);
      }

      // Nothing is pre-selected; Sign stays disabled until every answer is chosen.
      selectedBridge = null;
      selectedStatus = null;
      selectedAuvray = null;
      syncSelectionUI();

      backdrop.classList.remove("hidden");
    },
    close,
    isOpen: () => !backdrop.classList.contains("hidden"),
  };
}
