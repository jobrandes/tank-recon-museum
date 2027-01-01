export type MissionType = "locate" | "quiz";

export interface QuizOption {
  id: string;
  text: string;
}

export interface ReconMission {
  id: string;
  step: number;
  type: MissionType;
  code: string;
  prompt: string;
  hint: string;
  targetHotspotId?: string;
  options?: QuizOption[];
  correctOptionId?: string;
  /** Which Field Manual entry IDs unlock upon completing this mission. */
  unlocks: string[];
  explanation: string;
  points: number;
}

export interface FieldManualEntry {
  id: string;
  category: string;
  title: string;
  specLine: string;
  summary: string;
  funFact: string;
}

export const RECON_MISSIONS: ReconMission[] = [
  {
    id: "m1-hvss",
    step: 1,
    type: "locate",
    code: "RECON-01",
    prompt: "Find the vertical coil-spring bogies that helped keep the Sherman moving over bumpy Normandy roads.",
    hint: "Look low along the side where the tracks meet the vertical spring bogies.",
    targetHotspotId: "hvss",
    unlocks: ["hvss"],
    explanation:
      "Spot on! Vertical Volute Spring Suspension (VVSS) bogies carried August 1944 Normandy Breakout Shermans including the M4A3(76)W, before the wider HVSS “Easy Eight” arrived in December 1944.",
    points: 100,
  },
  {
    id: "m2-hatches",
    step: 2,
    type: "locate",
    code: "RECON-02",
    prompt: "Locate where the driver and co-driver climb in and out of the hull safely.",
    hint: "Check the sloped front armor plate facing forward.",
    targetHotspotId: "front-hull",
    unlocks: ["front-hull"],
    explanation:
      "Great eye! The redesigned 47° front plate gave the M4A3 larger, safer hatches for the front crew.",
    points: 100,
  },
  {
    id: "m3-nickname",
    step: 3,
    type: "quiz",
    code: "INTEL-01",
    prompt: "During the August 1944 Normandy Breakout (post-Operation Cobra), which upgraded Sherman was entering frontline service with the 76 mm gun?",
    hint: "Our tank is set in August 1944—after the June 75 mm landings, and before December’s HVSS “Easy Eight.”",
    options: [
      { id: "a", text: "M4A3E8 “Easy Eight” with HVSS tracks" },
      { id: "b", text: "M4A3(76)W with VVSS tracks (following July’s M4A1(76)W)" },
      { id: "c", text: "Post-war M48 Patton tanks" },
      { id: "d", text: "WWI Mark IV landships" },
    ],
    correctOptionId: "b",
    unlocks: ["history-easy8"],
    explanation:
      "Correct! Following the June 1944 75 mm landings and Operation Cobra, the M4A1(76)W arrived in July and the welded-hull M4A3(76)W entered Normandy in August 1944. The HVSS “Easy Eight” (M4A3E8) arrived in December 1944.",
    points: 150,
  },
  {
    id: "m4-cupola",
    step: 4,
    type: "locate",
    code: "RECON-03",
    prompt: "Find the lookout ring where the commander gets a 360-degree view of the terrain.",
    hint: "Look right on the very top of the turret.",
    targetHotspotId: "cupola",
    unlocks: ["cupola"],
    explanation:
      "Nice spotting! The all-around vision cupola let the commander navigate and communicate safely without exposing the crew.",
    points: 100,
  },
  {
    id: "m5-engine",
    step: 5,
    type: "quiz",
    code: "INTEL-02",
    prompt: "Which company built the 450-horsepower aluminum V8 engine under the rear deck?",
    hint: "You still see this famous American carmaker’s name on pickup trucks today!",
    options: [
      { id: "a", text: "Ford Motor Company (GAA V8)" },
      { id: "b", text: "Boeing Aircraft" },
      { id: "c", text: "Wright Brothers Workshop" },
      { id: "d", text: "Steamworks Rail Corp." },
    ],
    correctOptionId: "a",
    unlocks: ["engine-deck"],
    explanation:
      "You got it! Ford’s GAA V8 was originally engineered for aircraft, then adapted into a super-reliable 1,100-cubic-inch tank engine.",
    points: 150,
  },
  {
    id: "m6-gun",
    step: 6,
    type: "locate",
    code: "RECON-04",
    prompt: "Locate the upgraded main barrel with a muzzle brake at the tip to tame recoil.",
    hint: "Follow the longest piece extending out from the front of the turret.",
    targetHotspotId: "main-gun",
    unlocks: ["main-gun"],
    explanation:
      "Mission complete! The 76 mm M1A2 gun included a muzzle brake and a gyro-stabilizer that kept it steadier over bumpy hills.",
    points: 150,
  },
];

export const FIELD_MANUAL_ENTRIES: FieldManualEntry[] = [
  {
    id: "hvss",
    category: "MOBILITY",
    title: "VVSS Suspension & Later HVSS",
    specLine: "16.5-inch tracks • Vertical Volute Spring Suspension",
    summary:
      "August 1944 Normandy Breakout Shermans—including the M4A3(76)W—rode on VVSS vertical coil bogies. Later in December 1944, the M4A3E8 “Easy Eight” introduced wider 23-inch HVSS tracks for deep mud and snow.",
    funFact: "Mechanics loved VVSS because bogie assemblies could be unbolted and swapped right in the field!",
  },
  {
    id: "front-hull",
    category: "DESIGN",
    title: "Sloped Front Armor & Hatches",
    specLine: "63.5 mm plate angled at 47°",
    summary:
      "By tilting steel armor at a sharp angle, engineers boosted effective protection while making the front hatches larger for safe entry and exit.",
    funFact: "The smooth single-piece front plate was also faster to manufacture and inspect.",
  },
  {
    id: "history-easy8",
    category: "HISTORY",
    title: "Sherman Timeline: August 1944 Breakout",
    specLine: "M4/M4A1 (Jun) → M4A3(76)W (Aug) → M4A3E8 (Dec)",
    summary:
      "Set in August 1944 during the Normandy Breakout (post-Operation Cobra), our M4A3(76)W welded-hull Sherman with its 76 mm gun and VVSS bogies is historically accurate for the campaign. Wider HVSS “Easy Eight” (M4A3E8) tanks arrived later in December 1944.",
    funFact: "Over 49,000 Sherman tanks of all versions were built—more than any other American tank.",
  },
  {
    id: "cupola",
    category: "OBSERVATION",
    title: "Commander’s 360° Vision Cupola",
    specLine: "6 periscope vision blocks • Rotating ring",
    summary:
      "Positioned atop the turret so the commander could read maps, check landmarks, and coordinate the 5-person crew in every direction.",
    funFact: "A Sherman operated like a synchronized 5-person sports team inside a tight steel cabin.",
  },
  {
    id: "engine-deck",
    category: "POWERPLANT",
    title: "Ford GAA V8 Engine Deck",
    specLine: "450 hp • 1,100 cu in aluminum V8",
    summary:
      "Accessible through the rear louvered deck, the liquid-cooled V8 propelled the M4A3(76)W up to 42 km/h (26 mph) on firm roads.",
    funFact: "Outside racks held rolled tents, spare tools, and canvas bags for long field trips.",
  },
  {
    id: "main-gun",
    category: "ENGINEERING",
    title: "76 mm M1A2 Main Gun & Stabilizer",
    specLine: "Elevation: −10° to +25° • Gyro-stabilized",
    summary:
      "A longer high-velocity tube tipped with a slotted muzzle brake designed to vent gas sideways and soften backward recoil forces.",
    funFact: "Its single-axis gyro-stabilizer was cutting-edge 1940s robotics technology.",
  },
  {
    id: "hq-recon-map",
    category: "FIELD HQ",
    title: "1944 Aerial Reconnaissance Map",
    specLine: "1:25,000 Topographic Grid • Aerial Photo Mosaic",
    summary:
      "Unarmed photo-reconnaissance planes photographed bridges, hedgerows, and dirt roads from high altitude so tank commanders could plan safe routes.",
    funFact: "Map readers used magnifying stereoscopes to make flat aerial photos pop out in 3D!",
  },
  {
    id: "hq-field-radio",
    category: "SIGNALS",
    title: "WWII Field Radio Transceiver",
    specLine: "Vacuum-Tube HF/VHF Set • 42.8 MHz (fictionalized net label)",
    summary:
      "Connected fictionalized forward observation posts like OP-4 directly with Farmhouse Field HQs and tank columns miles away. The displayed 42.8 MHz “Easy Eight Net” callsign is a fictionalized training/museum reference label.",
    funFact: "Operators spoke clearly using the 1944 phonetic alphabet: Able, Baker, Charlie, Dog, Easy!",
  },
  {
    id: "hq-dispatch-board",
    category: "OPERATIONS",
    title: "HQ Operations & Field Orders Board",
    specLine: "August 1944 Normandy • Bridge Ratings & Recon Orders",
    summary:
      "Typewritten field dispatches covering hedgerow terrain, the fictionalized 40-tonne East Timber Bridge clearance, and convoy hold orders pending recon intel from OP-4 (fictionalized sector post).",
    funFact: "Every bridge received a yellow circular sign listing the maximum safe vehicle weight class.",
  },
  {
    id: "village-crossroads",
    category: "SECTOR",
    title: "Village Crossroads",
    specLine: "West Sector • Stone Café, Timber Barn & Motor Pool No. 2",
    summary:
      "A bustling Normandy junction linking the Farmhouse HQ, Ridge Overlook, and outer coastal lanes. Scouts refueled vehicles and checked French road signs here.",
    funFact: "Crossroads junctions were marked on Allied maps with numbered road-net codes so convoys stayed oriented in heavy fog!",
  },
];
