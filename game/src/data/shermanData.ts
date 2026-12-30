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

export const SHERMAN_HOTSPOTS: HotspotSpec[] = [
  {
    id: "main-gun",
    number: 1,
    label: "76 mm Main Gun",
    tag: "OPTICS & ENGINEERING",
    title: "76 mm M1A2 Main Gun",
    summary:
      "The “Easy Eight” upgraded earlier Shermans with a longer, higher-velocity 76 mm barrel and a distinctive muzzle brake at the tip to help reduce recoil force.",
    funFact:
      "A built-in gyro-stabilizer let the gunner keep the barrel steadier while rolling over bumpy fields—very advanced technology for 1944!",
    anchorNorm: [0.5, 0.72, 0.93],
    cameraOffset: [2.6, 1.3, 3.2],
  },
  {
    id: "hvss",
    number: 2,
    label: "HVSS Tracks",
    tag: "MOBILITY & SUSPENSION",
    title: "HVSS Suspension & Wide Tracks",
    summary:
      "“Easy Eight” earned its nickname from its experimental E8 Horizontal Volute Spring Suspension. Paired with wider 23-inch tracks, it spread the tank’s 33.6 tonnes over more ground.",
    funFact:
      "Wider tracks lowered ground pressure so the Sherman was far less likely to sink into soft mud or snow compared to narrower-tracked models.",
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
      "Later M4A3 models introduced a single smooth, angled front plate with larger hatches for the driver and co-driver, making maintenance and safe entry/exit much easier.",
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
