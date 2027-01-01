import {
  clearStoryFlags,
  hasStoryFlag,
  setStoryFlag,
  type SavedProgress,
} from "../data/saveStore";
import type { ClueSearchArea } from "./searchAreas";

export interface ClueReadingOption {
  label: string;
  sublabel: string;
  isRight: boolean;
  resultNote: string;
}

export interface ClueReadingSpec {
  discoveryId: string;
  leadFlag: string;
  title: string;
  zone: string;
  observation: string;
  rightFlag: string;
  wrongFlag: string;
  decoyCheckedFlag: string;
  decoyArea: ClueSearchArea;
  options: [ClueReadingOption, ClueReadingOption];
}

export const CLUE_READINGS: Record<string, ClueReadingSpec> = {
  "disc-depot-swallow": {
    discoveryId: "disc-depot-swallow",
    leadFlag: "md.lead.mark",
    title: "Chalk Mark on Crate",
    zone: "Supply Depot",
    observation:
      "One fuel can is missing from the crate. Drawn cleanly in white chalk on the corner plank is a small swallow — wings angled downward, beak pointed south toward the ridge lane.",
    rightFlag: "md.reading.mark.right",
    wrongFlag: "md.reading.mark.wrong",
    decoyCheckedFlag: "md.decoy.checked.mark",
    decoyArea: {
      id: "decoy-mark-village",
      label: "Village Crossroads (Unverified)",
      x: -138,
      z: 24,
      radius: 30,
    },
    options: [
      {
        label: "A courier's sign pointing south",
        sublabel: "Wings point toward the south clearing — someone helped him off the road.",
        isRight: true,
        resultNote: "Noted: chalk swallow points south toward the clearing.",
      },
      {
        label: "A depot tag for the village",
        sublabel: "Check near the village crossroads where supply carts pass.",
        isRight: false,
        resultNote: "Marked village crossroads on the map to check.",
      },
    ],
  },
  "disc-bridge-jeep": {
    discoveryId: "disc-bridge-jeep",
    leadFlag: "md.lead.jeep",
    title: "Overturned Jeep Site",
    zone: "Bridge & Creek",
    observation:
      "Skid marks drop off the low bank toward the creek. Empty seat, wool blanket gone. The front tires turned hard left into the brush on the south side of the creek, away from the village road.",
    rightFlag: "md.reading.jeep.right",
    wrongFlag: "md.reading.jeep.wrong",
    decoyCheckedFlag: "md.decoy.checked.jeep",
    decoyArea: {
      id: "decoy-jeep-village-edge",
      label: "West Village Edge (Unverified)",
      x: -116,
      z: 48,
      radius: 30,
    },
    options: [
      {
        label: "Low creek road — pulled south",
        sublabel: "Reyes and Kowalski match the tracks; somebody carried him off the bank.",
        isRight: true,
        resultNote: "Noted: tire tracks lead south off the low creek road.",
      },
      {
        label: "Doubled back toward the village",
        sublabel: "Check the west village edge where Callahan saw headlights.",
        isRight: false,
        resultNote: "Marked west village edge on the map to check.",
      },
    ],
  },
  "disc-north-wire": {
    discoveryId: "disc-north-wire",
    leadFlag: "md.lead.wire",
    title: "Cut Phone Wire",
    zone: "North Lane",
    observation:
      "Field telephone wire trimmed clean with nippers, both ends tucked neatly beneath a flat stone. Only the line running north toward the village HQ was silenced; the line toward the south clearing is untouched.",
    rightFlag: "md.reading.wire.right",
    wrongFlag: "md.reading.wire.wrong",
    decoyCheckedFlag: "md.decoy.checked.wire",
    decoyArea: {
      id: "decoy-wire-east-bank",
      label: "East Creek Bank (Unverified)",
      x: 118,
      z: -14,
      radius: 30,
    },
    options: [
      {
        label: "Silenced the north line to cover movement south",
        sublabel: "Somebody didn't want patrols calling in movement toward the clearing.",
        isRight: true,
        resultNote: "Noted: north lane wire cut deliberately; south line left live.",
      },
      {
        label: "Raiders cut it near the bridge",
        sublabel: "Search the east bank past the creek for a crossing party.",
        isRight: false,
        resultNote: "Marked east creek bank on the map to check.",
      },
    ],
  },
};

export interface WitnessDialogueSpec {
  npcId: string;
  speaker: string;
  role: string;
  flag: string;
  opening: string;
  question: string;
  answer: string;
}

export const WITNESS_DIALOGUES: Record<string, WitnessDialogueSpec> = {
  "npc-farmhouse-guard": {
    npcId: "npc-farmhouse-guard",
    speaker: "Pfc. Sam Callahan",
    role: "HQ Sentry • Farmhouse Gate",
    flag: "md.witness.callahan",
    opening:
      "“Frye went out past this gate at 2140 sharp, blackout lights barely on. I watched the tail fade out.”",
    question: "Which way did he turn past the fork?",
    answer:
      "“West — straight toward the village crossroads. I'm almost sure of it. Maybe he took the wrong bend in the fog, or maybe Kowalski's got his clock wrong again.”",
  },
  "npc-op4-spotter-w": {
    npcId: "npc-op4-spotter-w",
    speaker: "Sgt. Mateo Reyes",
    role: "Forward Observer • OP-4 Bunker",
    flag: "md.witness.reyes",
    opening:
      "“Quiet night until past ten. Nothing moved on the village road that I saw through the glass.”",
    question: "Did you hear a jeep anywhere after 2140?",
    answer:
      "“Yeah — around 2205. An engine coughed and died down by the creek, south side of the timber bridge. Never heard it start back up. Callahan must've seen a supply truck heading into the village.”",
  },
};

export function getActiveDecoySearchAreas(progress: SavedProgress): ClueSearchArea[] {
  const out: ClueSearchArea[] = [];
  for (const spec of Object.values(CLUE_READINGS)) {
    if (
      hasStoryFlag(progress, spec.wrongFlag) &&
      !hasStoryFlag(progress, spec.rightFlag) &&
      !hasStoryFlag(progress, spec.decoyCheckedFlag)
    ) {
      out.push(spec.decoyArea);
    }
  }
  return out;
}

export interface DecoyCheckResult {
  clearedSpec: ClueReadingSpec;
  hintTitle: string;
  hintBody: string;
}

/**
 * If the player walks into an empty wrong-reading search circle, turn that clue
 * into a correct one so investigation never blocks progress.
 */
export function checkEmptyDecoyArea(
  playerPos: { x: number; z: number },
  progress: SavedProgress
): DecoyCheckResult | null {
  for (const spec of Object.values(CLUE_READINGS)) {
    if (
      !hasStoryFlag(progress, spec.wrongFlag) ||
      hasStoryFlag(progress, spec.decoyCheckedFlag)
    ) {
      continue;
    }
    const dist = Math.hypot(
      playerPos.x - spec.decoyArea.x,
      playerPos.z - spec.decoyArea.z
    );
    if (dist <= 18) {
      clearStoryFlags(progress, [spec.wrongFlag]);
      setStoryFlag(progress, spec.rightFlag);
      setStoryFlag(progress, spec.decoyCheckedFlag);
      return {
        clearedSpec: spec,
        hintTitle: "Nothing Here — Cold Trail",
        hintBody:
          "No sign of Frye or his jeep here. You rethink what you saw at the clue and cross this area off.",
      };
    }
  }
  return null;
}

export interface InvestigationModalController {
  openClueReading: (
    spec: ClueReadingSpec,
    progress: SavedProgress,
    onChosen: (option: ClueReadingOption) => void
  ) => void;
  openWitness: (
    spec: WitnessDialogueSpec,
    progress: SavedProgress,
    onDone: () => void
  ) => void;
  close: () => void;
  isOpen: () => boolean;
}

export function createInvestigationModal(): InvestigationModalController {
  const backdrop = document.createElement("div");
  backdrop.id = "investigation-modal";
  backdrop.className = "modal-backdrop hidden";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-label", "Field Observation");

  backdrop.innerHTML = `
    <div class="modal-card dialogue-card">
      <div class="modal-header">
        <div>
          <span id="inv-eyebrow" class="eyebrow">FIELD OBSERVATION</span>
          <h2 id="inv-title">Evidence</h2>
        </div>
        <button id="inv-close-btn" class="icon-btn large" title="Close">✕</button>
      </div>
      <p id="inv-body" class="dialogue-text"></p>
      <div id="inv-choices" class="dialogue-choices"></div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const eyebrowEl = backdrop.querySelector("#inv-eyebrow") as HTMLSpanElement;
  const titleEl = backdrop.querySelector("#inv-title") as HTMLHeadingElement;
  const bodyEl = backdrop.querySelector("#inv-body") as HTMLParagraphElement;
  const choicesEl = backdrop.querySelector("#inv-choices") as HTMLDivElement;
  const closeBtn = backdrop.querySelector("#inv-close-btn") as HTMLButtonElement;

  const close = () => {
    backdrop.classList.add("hidden");
  };

  closeBtn.addEventListener("click", close);

  return {
    openClueReading(spec, progress, onChosen) {
      eyebrowEl.textContent = `CLUE READING • ${spec.zone.toUpperCase()}`;
      titleEl.textContent = spec.title;
      bodyEl.textContent = spec.observation;
      choicesEl.innerHTML = "";

      for (const opt of spec.options) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dialogue-choice-btn";
        btn.innerHTML = `<strong>${opt.label}</strong><br><span style="opacity:0.82;font-size:0.88em;">${opt.sublabel}</span>`;
        btn.addEventListener("click", () => {
          setStoryFlag(progress, spec.leadFlag);
          if (opt.isRight) {
            clearStoryFlags(progress, [spec.wrongFlag]);
            setStoryFlag(progress, spec.rightFlag);
          } else {
            clearStoryFlags(progress, [spec.rightFlag, spec.decoyCheckedFlag]);
            setStoryFlag(progress, spec.wrongFlag);
          }
          close();
          onChosen(opt);
        });
        choicesEl.appendChild(btn);
      }

      backdrop.classList.remove("hidden");
    },

    openWitness(spec, progress, onDone) {
      eyebrowEl.textContent = spec.role.toUpperCase();
      titleEl.textContent = spec.speaker;
      bodyEl.textContent = spec.opening;
      choicesEl.innerHTML = "";

      const askBtn = document.createElement("button");
      askBtn.type = "button";
      askBtn.className = "dialogue-choice-btn";
      askBtn.textContent = spec.question;
      askBtn.addEventListener("click", () => {
        setStoryFlag(progress, spec.flag);
        bodyEl.textContent = spec.answer;
        choicesEl.innerHTML = "";
        const leaveBtn = document.createElement("button");
        leaveBtn.type = "button";
        leaveBtn.className = "dialogue-choice-btn";
        leaveBtn.textContent = "Note it and move on.";
        leaveBtn.addEventListener("click", () => {
          close();
          onDone();
        });
        choicesEl.appendChild(leaveBtn);
      });

      const closeChoice = document.createElement("button");
      closeChoice.type = "button";
      closeChoice.className = "dialogue-choice-btn";
      closeChoice.textContent = "Leave.";
      closeChoice.addEventListener("click", () => {
        close();
        onDone();
      });

      choicesEl.appendChild(askBtn);
      choicesEl.appendChild(closeChoice);
      backdrop.classList.remove("hidden");
    },

    close,
    isOpen: () => !backdrop.classList.contains("hidden"),
  };
}
