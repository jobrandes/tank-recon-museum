import type { FryeEscortMode } from "./fryeEscort";

export interface EscortChoiceBeat {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  prompt: string;
  choices: [
    { id: "wait"; label: string; sublabel: string; resultLine: string },
    { id: "crouch"; label: string; sublabel: string; resultLine: string },
    { id: "detour"; label: string; sublabel: string; resultLine: string },
  ];
}

export interface FryeBanterLine {
  id: string;
  triggerBelowZ: number;
  text: string;
}

/**
 * Three patrol-tension decision points along the walk from the south clearing
 * (z=96) back to Farmhouse HQ (z=-68.8).
 */
export const ESCORT_CHOICE_BEATS: EscortChoiceBeat[] = [
  {
    id: "beat-hedge-gap",
    label: "South Hedge Gap",
    x: -22,
    z: 54,
    radius: 16,
    prompt:
      "“Hold up — I can hear boots up the lane. If we cross here, how do you want to play it?”",
    choices: [
      {
        id: "wait",
        label: "Wait behind cover",
        sublabel: "Keep Frye tucked in the brush until the lane clears.",
        resultLine: "“Good call. I'll keep low — tap me when it's clear.”",
      },
      {
        id: "crouch",
        label: "Crouch through the hedge",
        sublabel: "Move slowly together and stay out of sightlines.",
        resultLine: "“Right behind you. Spoon's holding steady.”",
      },
      {
        id: "detour",
        label: "Take the long way east",
        sublabel: "Circle wide past the creek edge away from the village.",
        resultLine: "“Longer walk beats a closer look. Lead the way.”",
      },
    ],
  },
  {
    id: "beat-open-lane",
    label: "Crossroads Approach",
    x: -18,
    z: 6,
    radius: 16,
    prompt:
      "“Wide stretch ahead. Kowalski said the village road had eyes on it — your call.”",
    choices: [
      {
        id: "wait",
        label: "Wait for a gap",
        sublabel: "Hide Frye here and watch the patrol turn back.",
        resultLine: "“I'm not going anywhere. Tell me when.”",
      },
      {
        id: "crouch",
        label: "Crouch straight across",
        sublabel: "Cut noise and silhouette across the open grass.",
        resultLine: "“Low and quick. Keep the pouch on my good side.”",
      },
      {
        id: "detour",
        label: "Skirt wide east",
        sublabel: "Stay clear of the crossroads hedges even if it takes longer.",
        resultLine: "“Smart. My wrist can handle a few extra yards.”",
      },
    ],
  },
  {
    id: "beat-hq-approach",
    label: "Farmhouse Approach",
    x: -14,
    z: -36,
    radius: 16,
    prompt:
      "“Almost to the yard. Last stretch where they might glass the gate.”",
    choices: [
      {
        id: "wait",
        label: "Pause and listen",
        sublabel: "Hold Frye in the ditch for a beat before moving up.",
        resultLine: "“Callahan better not mistake us for raiders.”",
      },
      {
        id: "crouch",
        label: "Slip in crouched",
        sublabel: "Keep low along the stone wall into HQ.",
        resultLine: "“On your heels. Miller's gonna owe us both coffee.”",
      },
      {
        id: "detour",
        label: "Come around the side gate",
        sublabel: "Take the longer fence line to avoid the open lane.",
        resultLine: "“Fair enough — no sense blowing it ten yards out.”",
      },
    ],
  },
];

/**
 * Short, human lines from T/5 Daniel Frye during the walk home.
 * Reuses the exact facts established in docs/phase3_dialogue_nodes.json.
 */
export const FRYE_BANTER_LINES: FryeBanterLine[] = [
  {
    id: "frye-line-spoon",
    triggerBelowZ: 76,
    text: "“A lady splinted this wrist with a wooden spoon. Told me I was heavy.”",
  },
  {
    id: "frye-line-tree",
    triggerBelowZ: 42,
    text: "“A tree came out of nowhere last night. Nobody ever believes that about trees.”",
  },
  {
    id: "frye-line-coffee",
    triggerBelowZ: 14,
    text: "“Kowalski had coffee on for me at 2140. Probably turned into axle grease by now.”",
  },
  {
    id: "frye-line-bridge",
    triggerBelowZ: -18,
    text: "“If I hadn't ditched that jeep, I'd have crossed the bridge first. Keep thinking about that.”",
  },
];

export interface EscortBeatsController {
  update: (
    playerPos: { x: number; z: number },
    fryeMode: FryeEscortMode,
    modalOpen: boolean,
    callbacks: {
      onBanter: (line: string) => void;
      onChoiceSelected: (action: "wait" | "crouch" | "detour", resultLine: string) => void;
    }
  ) => void;
  isOpen: () => boolean;
  reset: () => void;
}

export function createEscortBeatsController(): EscortBeatsController {
  const seenChoices = new Set<string>();
  const seenBanter = new Set<string>();

  const backdrop = document.createElement("div");
  backdrop.id = "escort-choice-modal";
  backdrop.className = "modal-backdrop hidden";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-label", "Escort Choice");

  backdrop.innerHTML = `
    <div class="modal-card dialogue-card">
      <div class="modal-header">
        <div>
          <span id="escort-eyebrow" class="eyebrow">T/5 DANIEL FRYE</span>
          <h2 id="escort-title">Patrol Ahead</h2>
        </div>
        <button id="escort-close-btn" class="icon-btn large" title="Dismiss">✕</button>
      </div>
      <p id="escort-body" class="dialogue-text"></p>
      <div id="escort-choices" class="dialogue-choices"></div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const eyebrowEl = backdrop.querySelector("#escort-eyebrow") as HTMLSpanElement;
  const titleEl = backdrop.querySelector("#escort-title") as HTMLHeadingElement;
  const bodyEl = backdrop.querySelector("#escort-body") as HTMLParagraphElement;
  const choicesEl = backdrop.querySelector("#escort-choices") as HTMLDivElement;
  const closeBtn = backdrop.querySelector("#escort-close-btn") as HTMLButtonElement;

  const close = () => backdrop.classList.add("hidden");
  closeBtn.addEventListener("click", close);

  return {
    update(playerPos, fryeMode, modalOpen, callbacks) {
      if (fryeMode !== "following" && fryeMode !== "in_jeep") return;

      // Non-blocking warm banter lines as Frye walks north
      for (const line of FRYE_BANTER_LINES) {
        if (!seenBanter.has(line.id) && playerPos.z < line.triggerBelowZ) {
          seenBanter.add(line.id);
          callbacks.onBanter(line.text);
          break;
        }
      }

      if (modalOpen || !backdrop.classList.contains("hidden")) return;

      // Spatial patrol-tension choice points (only while walking him on foot)
      if (fryeMode !== "following") return;
      for (const beat of ESCORT_CHOICE_BEATS) {
        if (seenChoices.has(beat.id)) continue;
        const dist = Math.hypot(playerPos.x - beat.x, playerPos.z - beat.z);
        if (dist <= beat.radius) {
          seenChoices.add(beat.id);
          eyebrowEl.textContent = `T/5 DANIEL FRYE • ${beat.label.toUpperCase()}`;
          titleEl.textContent = beat.label;
          bodyEl.textContent = beat.prompt;
          choicesEl.innerHTML = "";
          for (const ch of beat.choices) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "dialogue-choice-btn";
            btn.innerHTML = `<strong>${ch.label}</strong><br><span style="opacity:0.82;font-size:0.88em;">${ch.sublabel}</span>`;
            btn.addEventListener("click", () => {
              close();
              callbacks.onChoiceSelected(ch.id, ch.resultLine);
            });
            choicesEl.appendChild(btn);
          }
          backdrop.classList.remove("hidden");
          break;
        }
      }
    },
    isOpen: () => !backdrop.classList.contains("hidden"),
    reset() {
      seenChoices.clear();
      seenBanter.clear();
      close();
    },
  };
}
