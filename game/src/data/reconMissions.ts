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

export type JournalClassification =
  | "historical_fact"
  | "inspired_by_history"
  | "fictional_narrative";

export type JournalConfidence = "high" | "medium" | "low";

export type JournalEntryType = "historical" | "narrative" | "field_note" | "brief";

export type JournalSectionId =
  | "current"
  | "operations"
  | "field_notes"
  | "intelligence"
  | "terrain_history"
  | "endings";

export interface FieldManualEntry {
  id: string;
  category: string;
  title: string;
  period: string;
  location: string;
  specLine: string;
  summary: string;
  deeperReading: string;
  sourceUrls: string[];
  classification: JournalClassification;
  confidence: JournalConfidence;
  funFact: string;
  type?: JournalEntryType;
  section?: JournalSectionId;
  unlockFlags?: string[];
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
    period: "June–December 1944",
    location: "Normandy & Western Europe",
    specLine: "16.5-inch tracks • Vertical Volute Spring Suspension",
    summary:
      "August 1944 Normandy Breakout Shermans—including the M4A3(76)W—rode on VVSS vertical coil bogies. Later in December 1944, the M4A3E8 “Easy Eight” introduced wider 23-inch HVSS tracks for deep mud and snow.",
    deeperReading:
      "Early-to-mid 1944 Shermans in Normandy used Vertical Volute Spring Suspension (VVSS), which was compact and easy to swap in field workshops. Horizontal Volute Spring Suspension (HVSS) widened the track footprint to 23 inches and entered widespread ETO combat service in December 1944 with the M4A3E8.",
    sourceUrls: [
      "https://tanks-encyclopedia.com/ww2/us/m4_sherman.php",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "Mechanics loved VVSS because bogie assemblies could be unbolted and swapped right in the field!",
  },
  {
    id: "front-hull",
    category: "DESIGN",
    title: "Sloped Front Armor & Hatches",
    period: "1944 (Large-Hatch Hull)",
    location: "US Production & ETO",
    specLine: "63.5 mm plate angled at 47°",
    summary:
      "By tilting steel armor at a sharp angle, engineers boosted effective protection while making the front hatches larger for safe entry and exit.",
    deeperReading:
      "Late-production welded M4A3 hulls replaced the earlier 56° stepped glacis with a single 47° large-hatch plate (63.5 mm / 2.5 in thick), simplifying manufacturing and improving crew escape ergonomics.",
    sourceUrls: [
      "https://tanks-encyclopedia.com/ww2/us/m4_sherman.php",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "The smooth single-piece front plate was also faster to manufacture and inspect.",
  },
  {
    id: "history-easy8",
    category: "HISTORY",
    title: "Sherman Timeline: August 1944 Breakout",
    period: "June–December 1944",
    location: "Normandy Campaign",
    specLine: "M4/M4A1 (Jun) → M4A3(76)W (Aug) → M4A3E8 (Dec)",
    summary:
      "Set in August 1944 during the Normandy Breakout (post-Operation Cobra), our M4A3(76)W welded-hull Sherman with its 76 mm gun and VVSS bogies is historically accurate for the campaign. Wider HVSS “Easy Eight” (M4A3E8) tanks arrived later in December 1944.",
    deeperReading:
      "The June 1944 D-Day landings relied primarily on 75 mm M4 and M4A1 Shermans. Cast-hull M4A1(76)W tanks began entering combat in July 1944 during Operation Cobra, followed by welded-hull M4A3(76)W models in August and HVSS M4A3E8 “Easy Eight” variants in December 1944.",
    sourceUrls: [
      "https://history.army.mil/html/books/007/7-4-1/index.html",
      "https://tanks-encyclopedia.com/ww2/us/m4_sherman.php",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "Over 49,000 Sherman tanks of all versions were built—more than any other American tank.",
  },
  {
    id: "cupola",
    category: "OBSERVATION",
    title: "Commander’s 360° Vision Cupola",
    period: "1943–1945",
    location: "US Armored Forces",
    specLine: "6 periscope vision blocks • Rotating ring",
    summary:
      "Positioned atop the turret so the commander could read maps, check landmarks, and coordinate the 5-person crew in every direction.",
    deeperReading:
      "Later T23 turret installations on 76 mm Shermans included an all-around vision cupola with six glass vision blocks, reducing blind spots while buttoned up.",
    sourceUrls: [
      "https://tanks-encyclopedia.com/ww2/us/m4_sherman.php",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "A Sherman operated like a synchronized 5-person sports team inside a tight steel cabin.",
  },
  {
    id: "engine-deck",
    category: "POWERPLANT",
    title: "Ford GAA V8 Engine Deck",
    period: "1942–1945",
    location: "M4A3 Series",
    specLine: "450 hp • 1,100 cu in aluminum V8",
    summary:
      "Accessible through the rear louvered deck, the liquid-cooled V8 propelled the M4A3(76)W up to 42 km/h (26 mph) on firm roads.",
    deeperReading:
      "Derived from Ford’s experimental aircraft V12 program, the GAA V8 delivered 450–500 hp gross depending on rating and became the US Army’s preferred Sherman powerplant for reliability and ease of service.",
    sourceUrls: [
      "https://tanks-encyclopedia.com/ww2/us/m4_sherman.php",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "Outside racks held rolled tents, spare tools, and canvas bags for long field trips.",
  },
  {
    id: "main-gun",
    category: "ENGINEERING",
    title: "76 mm M1A2 Main Gun & Stabilizer",
    period: "Mid–Late 1944",
    location: "ETO Armored Divisions",
    specLine: "Elevation: −10° to +25° • Gyro-stabilized",
    summary:
      "A longer high-velocity tube tipped with a slotted muzzle brake designed to vent gas sideways and soften backward recoil forces.",
    deeperReading:
      "The 76 mm M1 series offered higher armor-piercing velocity than the 75 mm M3 gun while retaining a single-axis gyrostabilizer in elevation. The threaded muzzle brake entered service on M1A2 barrels during late 1944.",
    sourceUrls: [
      "https://tanks-encyclopedia.com/ww2/us/m4_sherman.php",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "Its single-axis gyro-stabilizer was cutting-edge 1940s robotics technology.",
  },
  {
    id: "hq-recon-map",
    category: "FIELD HQ",
    title: "1944 Aerial Reconnaissance Map",
    period: "August 1944",
    location: "Normandy Sector (Fictionalized Grid)",
    specLine: "1:25,000 Topographic Grid • Aerial Photo Mosaic",
    summary:
      "Unarmed photo-reconnaissance planes photographed bridges, hedgerows, and dirt roads from high altitude so tank commanders could plan safe routes.",
    deeperReading:
      "Allied armies paired 1:25,000 topographic sheets with updated aerial photo mosaics to map Normandy bocage lanes, bridge ratings, and roadblocks before armored columns moved.",
    sourceUrls: [
      "https://www.nationalww2museum.org/",
    ],
    classification: "inspired_by_history",
    confidence: "medium",
    funFact: "Map readers used magnifying stereoscopes to make flat aerial photos pop out in 3D!",
  },
  {
    id: "hq-field-radio",
    category: "SIGNALS",
    title: "WWII Field Radio Transceiver",
    period: "August 1944",
    location: "Fictionalized OP-4 / HQ Net",
    specLine: "VHF/FM Set • 42.8 MHz (fictionalized in-game net)",
    summary:
      "Connected fictionalized forward observation posts like OP-4 with Farmhouse Field HQ and other infantry sets. The displayed 42.8 MHz net label is fictionalized in-game tuning inside the real SCR-300 (40–48 Mc) band — it could not talk directly to a Sherman’s SCR-508 (20–27.9 Mc) armor radio.",
    deeperReading:
      "Portable US field sets such as the SCR-300 (BC-1000) operated in the 40–48 megacycle VHF FM band for company/battalion infantry voice nets. Because armored tanks used the separate SCR-508 (20–27.9 Mc) band, messages between infantry posts and tanks required relay or wire/messenger hand-off. The in-game frequency and callsign are fictionalized for readability.",
    sourceUrls: [
      "https://radiomuseum.org/r/military_bc_1000.html?language_id=2",
      "https://www.radiomuseum.org/r/military_bc604.html?language_id=2",
    ],
    classification: "inspired_by_history",
    confidence: "high",
    funFact: "Operators in 1944 said ‘megacycles’ instead of ‘megahertz’—and used Able, Baker, Charlie, Dog, Easy!",
  },
  {
    id: "hq-dispatch-board",
    category: "OPERATIONS",
    title: "HQ Operations & Field Orders Board",
    period: "August 1944",
    location: "Farmhouse Field HQ (Fictionalized)",
    specLine: "August 1944 Normandy • Bridge Ratings & Recon Orders",
    summary:
      "Typewritten field dispatches covering hedgerow terrain, the fictionalized 40-tonne East Timber Bridge clearance, and convoy hold orders pending recon intel from OP-4 (fictionalized sector post).",
    deeperReading:
      "Allied engineers posted yellow circular bridge-classification signs showing maximum vehicle tonnage ratings before allowing medium tanks or supply convoys to cross.",
    sourceUrls: [
      "https://history.army.mil/",
    ],
    classification: "inspired_by_history",
    confidence: "medium",
    funFact: "Every bridge received a yellow circular sign listing the maximum safe vehicle weight class.",
  },
  {
    id: "village-crossroads",
    category: "SECTOR",
    title: "Village Crossroads",
    period: "August 1944",
    location: "West Sector (Fictionalized Layout)",
    specLine: "West Sector • Stone Café, Timber Barn & Motor Pool No. 2",
    summary:
      "A bustling Normandy junction linking the Farmhouse HQ, Ridge Overlook, and outer coastal lanes. Scouts refueled vehicles and checked French road signs here.",
    deeperReading:
      "Village Crossroads and Motor Pool No. 2 represent a composite, fictionalized Normandy lane layout designed to illustrate period vehicles, signage, and hedgerow sightlines within a compact 700 × 700 m playable sector.",
    sourceUrls: [],
    classification: "fictional_narrative",
    confidence: "medium",
    funFact: "Crossroads junctions were marked on Allied maps with numbered road-net codes so convoys stayed oriented in heavy fog!",
  },
  // --- Phase 3: The Missing Dispatch (12 sourced entries from docs/phase3_journal_seeds.json) ---
  {
    id: "jrn-bocage-breakout",
    category: "TERRAIN",
    title: "Out of the Hedgerows",
    period: "July 1944",
    location: "Normandy bocage; in game, North Lane & Village Crossroads",
    specLine: "Operation Cobra • 25–31 July 1944",
    summary:
      "Normandy's small fields were walled in by earth banks and hedges, some of them 15 feet tall. It took Operation Cobra, 25–31 July 1944, to get the US First Army clear of them.",
    deeperReading:
      "Early July was costly: First Army lost about 40,000 men in two weeks, nine in ten of them infantry. Tanks got help from a field invention credited to Sgt. Curtis Culin of the 102nd Cavalry Reconnaissance Squadron. Steel prongs, many cut from German beach obstacles, let a tank bite through a bank instead of climbing it. General Bradley held the device back until Cobra began. Sources disagree on how many tanks carried it: the official history says about three in five of First Army's, while the Army museum says nearly all.",
    sourceUrls: [
      "https://www.cheminsdememoire.gouv.fr/en/battle-hedgerows",
      "https://www.thenmusa.org/armyinnovations/rhinotank/",
      "https://en.wikipedia.org/wiki/Rhino_tank",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "The hedge-cutting prongs earned their tanks a nickname: Rhinos.",
  },
  {
    id: "jrn-recon-by-stealth",
    category: "RECON",
    title: "See Without Being Seen",
    period: "August 1944",
    location: "US Army doctrine; in game, every patrol zone",
    specLine: "War Department FM 2-30 • 28 August 1944",
    summary:
      "The Army's 1944 cavalry reconnaissance manual told scouts to fight only as much as the mission needed, and to go around enemy patrols when they could.",
    deeperReading:
      "Field Manual 2-30, dated 28 August 1944, also says first contact and vital terrain information should be sent at once, and that reports should be factual and passed up without interpretation. Real cavalry units often had to fight for information anyway, and later Army studies criticised the doctrine for not expecting it. This game keeps to the quieter half of the job.",
    sourceUrls: [
      "https://ia802706.us.archive.org/0/items/Fm2-301944/Fm2-301944.pdf",
      "https://apps.dtic.mil/sti/tr/pdf/ADA299016.pdf",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "The same manual told scouts to send vital terrain information at once, and to neighbouring units too.",
  },
  {
    id: "jrn-motor-messengers",
    category: "SIGNALS",
    title: "The Messenger Gets Through",
    period: "Summer 1944",
    location: "Behind the front; in game, Farmhouse HQ to Motor Pool No. 2",
    specLine: "Signal Corps Motor Messenger Companies • Day & night runs",
    summary:
      "Before permanent radio and telephone stations were ready, Signal Corps motor messengers carried the traffic by road, day and night.",
    deeperReading:
      "A wartime Army booklet describes messengers driving through minefields and losing men and vehicles. Drivers sometimes destroyed their papers rather than let them be captured, and light aircraft were sometimes used for the most urgent messages. The booklet was written to raise morale, so read its tone with care.",
    sourceUrls: ["https://lonesentry.com/gi_stories_booklets/signalcorps"],
    classification: "historical_fact",
    confidence: "medium",
    funFact: "Some messages were urgent enough to go by light aircraft.",
  },
  {
    id: "jrn-ee8-telephone",
    category: "SIGNALS",
    title: "The Telephone in the Leather Case",
    period: "World War II",
    location: "US Army field positions; in game, Farmhouse HQ table",
    specLine: "EE-8-A • Leather case • Hand-cranked magneto",
    summary:
      "The EE-8 field telephone ran over wire, not radio. The user turned a crank to ring the other end.",
    deeperReading:
      "The Smithsonian holds an EE-8-A made by American Electric, in a leather case with a hand-cranked magneto. Its example was later used as a prop on the television series M*A*S*H. Wire was harder to overhear than radio but easy to break: a wartime Signal Corps account calls patrolling the lines a 24-hour job.",
    sourceUrls: [
      "https://www.si.edu/object/nmah_1081464",
      "https://lonesentry.com/gi_stories_booklets/signalcorps",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "The Smithsonian's example later appeared on M*A*S*H.",
  },
  {
    id: "jrn-scr300-radio",
    category: "SIGNALS",
    title: "A Radio You Could Walk With",
    period: "1943–1945",
    location: "US infantry units; in game, Farmhouse HQ radio bench",
    specLine: "SCR-300 • 40–48 megacycles FM • 35 lb",
    summary:
      "The SCR-300 was a 35-pound FM backpack radio covering 40 to 48 megacycles. It was the first set to be nicknamed the walkie-talkie.",
    deeperReading:
      "It was built by Galvin Manufacturing, later Motorola, and used in Normandy. Range figures vary from about 3 miles to 10 or more depending on the source and the ground. A Sherman's usual SCR-508 covered 20 to 27.9 megacycles, so the two could not talk to each other directly.",
    sourceUrls: [
      "https://www.motorolasolutions.com/en_us/about/history/explore-motorola-heritage/first-fm-portable-two-way-radio.html",
      "https://radiomuseum.org/r/military_bc_1000.html?language_id=2",
      "https://www.radiomuseum.org/r/military_bc604.html?language_id=2",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "It was the first radio to be called a walkie-talkie.",
  },
  {
    id: "jrn-net-42-8",
    category: "SIGNALS",
    title: "The 42.8 Net",
    period: "August 1944 (fictionalized)",
    location: "Farmhouse HQ and OP-4",
    specLine: "42.8 MHz • Fictionalized net • Inside the real SCR-300 band",
    summary:
      "FICTIONALIZED REFERENCE. The 42.8 MHz net was made up for this game. The number falls inside the real SCR-300 band, but no record of such a net has been found or is claimed.",
    deeperReading:
      "Soldiers in 1944 would have said megacycles, not megahertz. On this frequency, OP-4 could plausibly reach another SCR-300 at headquarters, but not a Sherman's standard radio.",
    sourceUrls: ["https://radiomuseum.org/r/military_bc_1000.html?language_id=2"],
    classification: "inspired_by_history",
    confidence: "medium",
    funFact: "A 1944 operator would have said 'megacycles'.",
  },
  {
    id: "jrn-op-4",
    category: "RECON",
    title: "OP-4",
    period: "August 1944 (fictionalized)",
    location: "OP-4, north-east of Farmhouse HQ",
    specLine: "Fictionalized post • Sgt. Reyes and Cpl. Delgado",
    summary:
      "FICTIONALIZED PLACE. OP-4 was created for this game. Observation posts like it were a normal part of reconnaissance work.",
    deeperReading:
      "The 1944 cavalry manual lists setting up and running observation posts among the intelligence officer's duties. OP-4's concrete shelter, its position and its crew, Sgt. Reyes and Cpl. Delgado, are invented.",
    sourceUrls: ["https://ia802706.us.archive.org/0/items/Fm2-301944/Fm2-301944.pdf"],
    classification: "inspired_by_history",
    confidence: "high",
    funFact: "A good observation post is one nobody can point to on a map.",
  },
  {
    id: "jrn-bridge-plates",
    category: "ENGINEERING",
    title: "Yellow Circles",
    period: "1944",
    location: "Allied vehicles & bridges; road signs and vehicle fronts",
    specLine: "Yellow circle • Black class number",
    summary:
      "Allied vehicles carried a number in a yellow circle showing their weight class. If a bridge was rated lower than the number, you did not cross.",
    deeperReading:
      "The plates let a driver, engineer or military policeman judge a crossing at a glance. Some vehicles had two numbers, one for driving alone and one for towing. The Museum of American Armor puts M4 medium tanks at roughly 30 to 36 tons. Later 76 mm models ran heavier: one reference gives the M4A3(76)W as 74,200 pounds ready for combat, about 37 US tons.",
    sourceUrls: [
      "https://www.museumofamericanarmor.com/blog/universalcarrier-0-3",
      "https://www.historyofwar.org/articles/weapons_medium_tank_M4A3_76W.html",
    ],
    classification: "historical_fact",
    confidence: "medium",
    funFact: "Some trucks carried two numbers: one alone, one with a trailer.",
  },
  {
    id: "jrn-east-timber-bridge",
    category: "ENGINEERING",
    title: "East Timber Bridge",
    period: "August 1944 (fictionalized)",
    location: "East Timber Bridge, over the east creek",
    specLine: "Fictionalized crossing • Class 40, later class 24",
    summary:
      "FICTIONALIZED PLACE. The bridge, its rating and its damage were created for this game.",
    deeperReading:
      "The idea behind it is real: engineers rated bridges, and a rating could change. The changed rating in The Missing Dispatch is part of the story, not a recorded event.",
    sourceUrls: ["https://www.museumofamericanarmor.com/blog/universalcarrier-0-3"],
    classification: "fictional_narrative",
    confidence: "high",
    funFact: "In the story, a truck can cross long after a Sherman has to stop.",
  },
  {
    id: "jrn-women-couriers",
    category: "RESISTANCE",
    title: "Messages in the Market Basket",
    period: "1940–1944",
    location: "Occupied France; lanes behind the Café du Carrefour",
    specLine: "Agents de liaison • On foot & by bicycle",
    summary:
      "Many of the Resistance's couriers were women. They carried messages on foot and by bicycle because they were less likely to be suspected.",
    deeperReading:
      "These liaison agents linked leaders with members, and moved papers, arms and ammunition hidden in baskets and baby carriages. Recognition came slowly: historians were still drawing attention to their work 70 years after D-Day.",
    sourceUrls: [
      "https://www.history.co.uk/article/women-in-the-french-resisitance",
      "https://theconversation.com/70-years-after-d-day-women-of-the-french-resistance-are-finally-being-recognised-27598",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "Arms and ammunition sometimes travelled in baby carriages.",
  },
  {
    id: "jrn-civilian-cost",
    category: "CIVILIANS",
    title: "What It Cost the Normans",
    period: "June–August 1944",
    location: "Normandy; in game, Village Crossroads",
    specLine: "Nearly 20,000 civilian deaths • Totals vary by source",
    summary:
      "Nearly 20,000 civilians in Normandy died in the fighting that freed them, most of them under bombardment.",
    deeperReading:
      "Saint-Lô was about 95 percent destroyed, and in the village of Évrecy more than one resident in ten was killed. Totals differ between historians. Many Normans were grateful for liberation and grieving at the same time, and for decades their losses got little attention beside the soldiers' story.",
    sourceUrls: [
      "https://www.cheminsdememoire.gouv.fr/en/french-civilian-victims-battle-normandy",
      "https://www.cheminsdememoire.gouv.fr/en/normandy-falaise-pocket",
      "https://www.ksat.com/news/world/2024/06/05/in-france-d-day-evokes-both-the-joys-of-liberation-and-the-pain-of-normandys-20000-civilian-dead/",
    ],
    classification: "historical_fact",
    confidence: "high",
    funFact: "Caen, Saint-Lô and Falaise were among the towns left in ruins.",
  },
  {
    id: "jrn-missing-dispatch",
    category: "STORY",
    title: "The Missing Dispatch",
    period: "August 1944 (fictional)",
    location: "Farmhouse HQ, east creek & Village Crossroads",
    specLine: "Fictional story • Real kinds of work",
    summary:
      "FICTIONAL STORY. T/5 Daniel Frye, Madeleine Auvray, the sealed pouch and the swallow mark are invented.",
    deeperReading:
      "The story borrows from real work: Army messengers on the road at night, French couriers passing word by bicycle, and engineers re-rating bridges. The June air raid that Auvray describes is not a specific recorded event, but losses like it were common.",
    sourceUrls: [
      "https://lonesentry.com/gi_stories_booklets/signalcorps",
      "https://www.history.co.uk/article/women-in-the-french-resisitance",
    ],
    classification: "fictional_narrative",
    confidence: "high",
    funFact: "'Hirondelle', the courier's code name, is French for swallow.",
    type: "narrative",
    section: "operations",
    unlockFlags: ["md.started"],
  },
  // --- Story-linked Player Field Notes (field_journal_design.md) ---
  {
    id: "note-first-clean-report",
    category: "FIELD NOTE",
    title: "1 August — First Clean Report",
    period: "August 1944 (personal note)",
    location: "Farmhouse HQ",
    specLine: "Operation Crossroads → The Missing Dispatch",
    summary:
      "Miller took the three tags without much comment. Then he told me about Frye. A twenty-minute run that never finished. The pouch is still out there. Column moves at dusk on yesterday's map unless somebody finds it.",
    deeperReading:
      "Personal observation written after returning from OP-4 and reporting the North Lane roadblock, south hedge ambush, and forward radio relay.",
    sourceUrls: [],
    classification: "fictional_narrative",
    confidence: "high",
    funFact: "Miller didn't smile — he just said there was a separate problem.",
    type: "field_note",
    section: "field_notes",
    unlockFlags: ["md.prologue.complete", "md.started"],
  },
  {
    id: "note-chalk-swallow",
    category: "FIELD NOTE",
    title: "The Chalk Swallow",
    period: "August 1944 (personal note)",
    location: "Old Supply Depot",
    specLine: "Trail lead • Depot Crate",
    summary:
      "One fuel can missing from the stack by the depot wall. Drawn cleanly in white chalk on the corner plank is a small swallow — neat, unhurried, like a receipt left for someone who knows how to read it.",
    deeperReading:
      "In the story, 'Hirondelle' (swallow) marks quiet civilian help behind the lines.",
    sourceUrls: [],
    classification: "fictional_narrative",
    confidence: "high",
    funFact: "Chalk washes off after a single Normandy rain.",
    type: "narrative",
    section: "field_notes",
    unlockFlags: ["md.lead.mark"],
  },
  {
    id: "note-low-road",
    category: "FIELD NOTE",
    title: "Low Road",
    period: "August 1944 (personal note)",
    location: "East Creek Bank",
    specLine: "Trail lead • Overturned Jeep",
    summary:
      "Found the jeep rolled onto its side below the east bridge. Driver's seat empty, wool blanket missing. Someone got him out. The question is who, and why they didn't bring him the rest of the way to the motor pool.",
    deeperReading:
      "Skid marks dropped straight off the bank toward the creek bed.",
    sourceUrls: [],
    classification: "fictional_narrative",
    confidence: "high",
    funFact: "The blanket was taken cleanly — whoever pulled him out wasn't in a panic.",
    type: "narrative",
    section: "field_notes",
    unlockFlags: ["md.lead.jeep"],
  },
  {
    id: "note-clean-cut",
    category: "FIELD NOTE",
    title: "Clean Cut on the North Lane",
    period: "August 1944 (personal note)",
    location: "North Lane Fence Line",
    specLine: "Trail lead • Cut Field Wire",
    summary:
      "Field telephone wire trimmed clean with nippers, both ends tucked neatly beneath a flat stone. Shellfire chews a line; it doesn't fold it away. Somebody wanted that lane quiet before dusk.",
    deeperReading:
      "Field wire linked forward listening posts back to Farmhouse HQ without broadcasting over radio.",
    sourceUrls: [],
    classification: "fictional_narrative",
    confidence: "high",
    funFact: "Wire cuts left under stones keep rain from grounding out a line someone plans to splice later.",
    type: "narrative",
    section: "field_notes",
    unlockFlags: ["md.lead.wire"],
  },
  // --- Final Report / Ending Pages (one per md.ending.*) ---
  {
    id: "note-ending-whole",
    category: "CLOSED",
    title: "After-Action — The Whole Picture",
    period: "August 1944 • Final Report",
    location: "Farmhouse HQ",
    specLine: "East Road • Class 24 Verified • Names Omitted",
    summary:
      "Reported the bridge at class 24. Trucks can cross; armor waits for the engineers. Did not put local names on the page. Miller said he would write 'local assistance' and misplace his pen. Column is moving.",
    deeperReading:
      "T/5 Daniel Frye is safe and the village remains out of official inquiry.",
    sourceUrls: [],
    classification: "fictional_narrative",
    confidence: "high",
    funFact: "Ending: Whole Picture.",
    type: "brief",
    section: "endings",
    unlockFlags: ["md.ending.whole"],
  },
  {
    id: "note-ending-name",
    category: "CLOSED",
    title: "After-Action — A Name Too Many",
    period: "August 1944 • Final Report",
    location: "Farmhouse HQ",
    specLine: "East Road • Class 24 Verified • Contact Named",
    summary:
      "Trucks over, armor waits. It was the right call for the column, but the contact behind the café went onto the paper with the rest of the report. Miller looked tired when he wrote it down.",
    deeperReading:
      "The armored column stayed safe, though official follow-up will now reach the village.",
    sourceUrls: [],
    classification: "fictional_narrative",
    confidence: "high",
    funFact: "Ending: Keep the Name.",
    type: "brief",
    section: "endings",
    unlockFlags: ["md.ending.name"],
  },
  {
    id: "note-ending-hold",
    category: "CLOSED",
    title: "After-Action — An Honest Blank",
    period: "August 1944 • Final Report",
    location: "Farmhouse HQ",
    specLine: "Column Held • Bridge Unconfirmed",
    summary:
      "Told Miller what I could prove and stopped there. Somebody up the line will shout about a late column, he said — not a lost one. Both the village and the Shermans stayed intact through dusk.",
    deeperReading:
      "Honesty without confirmation bought time at the cost of momentum.",
    sourceUrls: [],
    classification: "fictional_narrative",
    confidence: "high",
    funFact: "Ending: Hold the Report.",
    type: "brief",
    section: "endings",
    unlockFlags: ["md.ending.hold"],
  },
  {
    id: "note-ending-yesterday",
    category: "CLOSED",
    title: "After-Action — Yesterday's Map",
    period: "August 1944 • Final Report",
    location: "Farmhouse HQ",
    specLine: "Outdated Route • Column Turned Back",
    summary:
      "The lead tank stopped just short of the east bridge. Nobody was hurt, but three hours were lost and the whole valley heard the column turn around. Never file yesterday's map as today's.",
    deeperReading:
      "Even a careful column pays heavily when unverified routing goes onto the dispatch.",
    sourceUrls: [],
    classification: "fictional_narrative",
    confidence: "high",
    funFact: "Ending: Yesterday's Map.",
    type: "brief",
    section: "endings",
    unlockFlags: ["md.ending.yesterday"],
  },
];
