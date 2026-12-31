export interface CreditEntry {
  asset: string;
  author: string;
  license: string;
  url: string;
  note?: string;
}

export interface CreditGroup {
  category: string;
  items: CreditEntry[];
}

/**
 * Active external asset attributions mirrored from `docs/asset_credits.md`.
 * CC-BY-4.0 entries include author, license, and source link.
 */
const CREDIT_GROUPS: CreditGroup[] = [
  {
    category: "Vehicles & Aircraft",
    items: [
      {
        asset: "M4A3(76)W Sherman Tank",
        author: "Chuck Lee",
        license: "Free commercial use (Summer Engine)",
        url: "https://www.summerengine.com/asset-store/us-m4-sherman-tank-da8d1a37",
      },
      {
        asset: "Willys MB Jeep",
        author: "MattyNL",
        license: "CC-BY-4.0",
        url: "https://sketchfab.com/3d-models/willys-mb-jeep-red-orchestra-darkest-hour-3b005266a1514f7bb7370c86168aba98",
      },
      {
        asset: "GMC CCKW 353 2½-Ton 6×6 Cargo Truck",
        author: "Hot-Dog_1947",
        license: "CC-BY-4.0",
        url: "https://sketchfab.com/3d-models/trucks-call-of-duty-world-at-war-hd-cd08a3d280a744998d26567486c6dbd4",
      },
      {
        asset: "Military Heavy Cargo Truck",
        author: "Márk Kiss",
        license: "Free commercial use (Summer Engine)",
        url: "https://www.summerengine.com/asset-store/military-heavy-cargo-truck-bcd01895",
      },
      {
        asset: "P-51 Mustang",
        author: "Matteo Lopez Gauthier",
        license: "Free commercial use (Summer Engine)",
        url: "https://www.summerengine.com/asset-store/p-51-mustang-d35180ce",
      },
    ],
  },
  {
    category: "Structures",
    items: [
      {
        asset: "Normandy Stone House (Old European House)",
        author: "valk1r1n",
        license: "CC-BY-4.0",
        url: "https://sketchfab.com/3d-models/old-european-house-game-ready-ec96a821b1f42869b39b327698b68a5",
      },
      {
        asset: "Normandy Rural Brick House & Barn",
        author: "Vitalii.Sandula",
        license: "CC-BY-4.0",
        url: "https://sketchfab.com/3d-models/rural-brick-house-with-barn-and-chicken-coop-4708a315b2ff42d08c55c6f5d5ca7c21",
      },
      {
        asset: "Concrete WWII Bunker (OP-4)",
        author: "creator14",
        license: "Free commercial use (Summer Engine)",
        url: "https://www.summerengine.com/asset-store/realistic-military-bunker-8d9a103c",
      },
      {
        asset: "Alpine Stone Farmhouse",
        author: "David Rios",
        license: "Free commercial use (Summer Engine)",
        url: "https://www.summerengine.com/asset-store/alpine-stone-farmhouse-4e16051d",
      },
    ],
  },
  {
    category: "Characters",
    items: [
      {
        asset: "WWII Soldier (Helmet)",
        author: "Nazar Okruzhko (Назар Окружко)",
        license: "CC-BY-4.0",
        url: "https://sketchfab.com/3d-models/bj-blazkowicz-soldier-e-quake-champions-a9a76704d6cb4b23b847261029dbe868",
      },
      {
        asset: "WWII Soldier (Officer)",
        author: "Nazar Okruzhko (Назар Окружко)",
        license: "CC-BY-4.0",
        url: "https://sketchfab.com/3d-models/bj-blazkowicz-soldier-n-quake-champions-1bec9bb9fce242a3a651cd993148bbd6",
      },
    ],
  },
  {
    category: "Period Weapons (August 1944)",
    items: [
      {
        asset: "M1 Garand Rifle",
        author: "4882262",
        license: "CC-BY-4.0",
        url: "https://sketchfab.com/3d-models/m1-garand-rifle-6399af069ff548bf8ddbf7ce702673c5",
      },
      {
        asset: "M1 Carbine",
        author: "TastyTony",
        license: "CC-BY-4.0",
        url: "https://sketchfab.com/3d-models/low-poly-m1-carbine-4d3315a130ad4d6c838e3123b032c813",
      },
      {
        asset: "Thompson M1A1 SMG",
        author: "TastyTony",
        license: "CC-BY-4.0",
        url: "https://sketchfab.com/3d-models/low-poly-thompson-m1a1-6f090d072c094ddfb1f1ca5ca4827c88",
      },
    ],
  },
  {
    category: "Props & Field HQ Interior",
    items: [
      {
        asset: "Military Sandbag Barricade",
        author: "Deepak Thakur",
        license: "Free commercial use (Summer Engine)",
        url: "https://www.summerengine.com/asset-store/military-sandbag-barricade-ca211aa8",
      },
      {
        asset: "Vintage Field Radio, Oil Lamp, Command Table & Camp Stool",
        author: "Poly Haven",
        license: "CC0",
        url: "https://polyhaven.com/models",
      },
      {
        asset: "Scanned Boulder, Grass, Shrub, Tree & Military Crate",
        author: "Poly Haven",
        license: "CC0",
        url: "https://polyhaven.com/models",
      },
    ],
  },
  {
    category: "HDRI & PBR Textures",
    items: [
      {
        asset: "Farmland Overcast HDRI & Ground / Bark / Stone / Concrete / Planks / Rock / Meadow PBR Sets",
        author: "Poly Haven",
        license: "CC0",
        url: "https://polyhaven.com/textures",
      },
    ],
  },
];

function renderCredits(container: HTMLElement) {
  container.innerHTML = "";
  for (const group of CREDIT_GROUPS) {
    const section = document.createElement("section");
    section.className = "credits-group";

    const heading = document.createElement("h3");
    heading.className = "credits-group-title";
    heading.textContent = group.category;
    section.appendChild(heading);

    for (const item of group.items) {
      const row = document.createElement("div");
      row.className = "credit-row";

      const left = document.createElement("div");
      left.className = "credit-meta";

      const link = document.createElement("a");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "credit-asset-link";
      link.textContent = item.asset;

      const author = document.createElement("span");
      author.className = "credit-author";
      author.textContent = `by ${item.author}`;

      left.appendChild(link);
      left.appendChild(author);

      const badge = document.createElement("span");
      badge.className = "credit-license";
      badge.textContent = item.license;

      row.appendChild(left);
      row.appendChild(badge);
      section.appendChild(row);
    }

    container.appendChild(section);
  }
}

export function initCreditsModal() {
  const modal = document.getElementById("credits-modal");
  const listEl = document.getElementById("credits-list");
  const closeBtn = document.getElementById("close-credits");
  const titleBtn = document.getElementById("btn-title-credits");
  const settingsBtn = document.getElementById("btn-settings-credits");
  const settingsModal = document.getElementById("settings-modal");

  if (!modal || !listEl) return;

  renderCredits(listEl);

  const openCredits = () => {
    settingsModal?.classList.add("hidden");
    modal.classList.remove("hidden");
  };

  const closeCredits = () => {
    modal.classList.add("hidden");
  };

  titleBtn?.addEventListener("click", openCredits);
  settingsBtn?.addEventListener("click", openCredits);
  closeBtn?.addEventListener("click", closeCredits);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeCredits();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.classList.contains("hidden")) {
      closeCredits();
    }
  });
}
