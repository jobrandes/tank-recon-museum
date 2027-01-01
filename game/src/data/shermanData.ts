export interface HotspotSpec {
  id: string;
  number: number;
  label: string;
  tag: string;
  title: string;
  summary: string;
  funFact: string;
  /** Normalized position relative to tank bounding box (0..1 on X/Y/Z from min to max). */
  anchorNorm: [number, number, number];
  /** Camera offset relative to world anchor point (meters). */
  cameraOffset: [number, number, number];
}

export interface ShermanChronologyEntry {
  id: "early-normandy-75mm" | "august-1944-m4a3-76w" | "archive-easy-eight";
  label: string;
  timeframe: string;
  armament: string;
  suspension: string;
  roleInGame: string;
}

/**
 * Separated Sherman chronology records so early-Normandy 75 mm landings,
 * the active August 1944 M4A3(76)W playable vehicle, and December 1944
 * M4A3E8 "Easy Eight" archive context are never conflated.
 */
export const SHERMAN_CHRONOLOGY: ShermanChronologyEntry[] = [
  {
    id: "early-normandy-75mm",
    label: "M4 / M4A1 Sherman (75 mm)",
    timeframe: "June 1944 — Opening Normandy Landings",
    armament: "75 mm M3 gun",
    suspension: "VVSS (16.5-inch tracks)",
    roleInGame: "Historical baseline referenced in missions and Field Manual only.",
  },
  {
    id: "august-1944-m4a3-76w",
    label: "M4A3(76)W Sherman",
    timeframe: "August 1944 — Normandy Breakout (post-Operation Cobra)",
    armament: "76 mm M1A2 gun",
    suspension: "VVSS (16.5-inch tracks)",
    roleInGame: "Active in-game playable vehicle (32.3 tonnes).",
  },
  {
    id: "archive-easy-eight",
    label: "M4A3E8 Sherman “Easy Eight” (Archive Reference)",
    timeframe: "December 1944–1945 — Late-War / Post-Normandy",
    armament: "76 mm M1A2 gun",
    suspension: "HVSS (23-inch tracks)",
    roleInGame: "Archive/museum comparison only; NOT the opening Normandy vehicle.",
  },
];

export const SHERMAN_HOTSPOTS: HotspotSpec[] = [
  {
    id: "main-gun",
    number: 1,
    label: "76 mm Main Gun",
    tag: "OPTICS & ENGINEERING",
    title: "76 mm M1A2 Main Gun",
    summary:
      "The M4A3(76)W upgraded earlier 75 mm Normandy Shermans with a longer, higher-velocity 76 mm barrel and a distinctive muzzle brake on later production M1A2 guns to help reduce recoil force.",
    funFact:
      "A built-in gyro-stabilizer let the gunner keep the barrel steadier while rolling over bumpy fields—very advanced technology for 1944!",
    anchorNorm: [0.5, 0.72, 0.93],
    cameraOffset: [2.6, 1.3, 3.2],
  },
  {
    id: "hvss",
    number: 2,
    label: "VVSS Bogies",
    tag: "MOBILITY & SUSPENSION",
    title: "VVSS Suspension & Bogies",
    summary:
      "Our model shows Vertical Volute Spring Suspension (VVSS) bogies with vertical coil housings—the standard suspension on August 1944 Normandy Breakout M4A3(76)W tanks. Wider horizontal HVSS tracks arrived later in December 1944 on the M4A3E8 “Easy Eight.”",
    funFact:
      "VVSS bogies could be unbolted and swapped right in the field by tank mechanics—one reason Shermans stayed so reliable!",
    anchorNorm: [0.06, 0.16, 0.5],
    cameraOffset: [-4.4, 1.1, 2.2],
  },
  {
    id: "cupola",
    number: 3,
    label: "Commander’s Cupola",
    tag: "OBSERVATION & TEAMWORK",
    title: "All-Around Vision Cupola",
    summary:
      "Mounted on top of the turret, the commander’s cupola featured a ring of vision blocks giving a 360-degree view of the terrain while keeping the crew sheltered inside.",
    funFact:
      "A Sherman worked like a team sport: the driver steered, the co-driver monitored the radio, the loader kept things moving, the gunner aimed, and the commander navigated.",
    anchorNorm: [0.5, 0.94, 0.42],
    cameraOffset: [2.8, 2.2, -2.5],
  },
  {
    id: "front-hull",
    number: 4,
    label: "Sloped Hull",
    tag: "DESIGN & PROTECTION",
    title: "Sloped Front Armor & Hatches",
    summary:
      "Later welded M4A3(76)W models introduced a single smooth, angled front plate with larger hatches for the driver and co-driver, making maintenance and safe entry/exit much easier.",
    funFact:
      "Tilting steel armor at a 47° angle makes the plate effectively thicker from the front—clever geometry inspired by real physics!",
    anchorNorm: [0.5, 0.44, 0.72],
    cameraOffset: [-3.2, 1.6, 3.6],
  },
  {
    id: "engine-deck",
    number: 5,
    label: "Engine Deck",
    tag: "POWERPLANT & STOWAGE",
    title: "Ford GAA V8 Engine Deck",
    summary:
      "Under the rear louvered deck sat a massive 1,100-cubic-inch liquid-cooled aluminum V8 engine originally adapted from an aircraft engine program, producing 450 horsepower.",
    funFact:
      "Tank crews often carried extra bedrolls, spare tools, and canvas bags on the outside racks because space inside the hull was snug.",
    anchorNorm: [0.5, 0.56, 0.14],
    cameraOffset: [3.4, 2.6, -4.0],
  },
];
