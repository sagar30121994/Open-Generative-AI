// Panel layout presets for comic pages
// Each layout defines panels as {x, y, w, h} in percentage (0-100)

export const LAYOUTS = [
  {
    id: "full-page",
    name: "Full Page",
    icon: "□",
    description: "Single splash page",
    panels: [{ x: 0, y: 0, w: 100, h: 100 }],
  },
  {
    id: "vertical-2",
    name: "Vertical Split",
    icon: "▬",
    description: "2 horizontal panels",
    panels: [
      { x: 0, y: 0, w: 100, h: 48 },
      { x: 0, y: 52, w: 100, h: 48 },
    ],
  },
  {
    id: "horizontal-2",
    name: "Side by Side",
    icon: "▮▮",
    description: "2 vertical panels",
    panels: [
      { x: 0, y: 0, w: 48, h: 100 },
      { x: 52, y: 0, w: 48, h: 100 },
    ],
  },
  {
    id: "strip-3",
    name: "3 Strip",
    icon: "☰",
    description: "3 horizontal strips",
    panels: [
      { x: 0, y: 0, w: 100, h: 31 },
      { x: 0, y: 34, w: 100, h: 31 },
      { x: 0, y: 68, w: 100, h: 32 },
    ],
  },
  {
    id: "manga-4",
    name: "Manga 4-Panel",
    icon: "⊞",
    description: "Classic 2×2 grid",
    panels: [
      { x: 0, y: 0, w: 48, h: 48 },
      { x: 52, y: 0, w: 48, h: 48 },
      { x: 0, y: 52, w: 48, h: 48 },
      { x: 52, y: 52, w: 48, h: 48 },
    ],
  },
  {
    id: "l-shape",
    name: "L-Shape",
    icon: "⌐",
    description: "1 large + 2 small",
    panels: [
      { x: 0, y: 0, w: 60, h: 100 },
      { x: 64, y: 0, w: 36, h: 48 },
      { x: 64, y: 52, w: 36, h: 48 },
    ],
  },
  {
    id: "dynamic-4",
    name: "Dynamic",
    icon: "◫",
    description: "1 large + 3 small",
    panels: [
      { x: 0, y: 0, w: 100, h: 55 },
      { x: 0, y: 58, w: 32, h: 42 },
      { x: 34, y: 58, w: 32, h: 42 },
      { x: 68, y: 58, w: 32, h: 42 },
    ],
  },
  {
    id: "grid-6",
    name: "Grid 6",
    icon: "⊞⊞",
    description: "2×3 dense grid",
    panels: [
      { x: 0, y: 0, w: 48, h: 31 },
      { x: 52, y: 0, w: 48, h: 31 },
      { x: 0, y: 34, w: 48, h: 31 },
      { x: 52, y: 34, w: 48, h: 31 },
      { x: 0, y: 68, w: 48, h: 32 },
      { x: 52, y: 68, w: 48, h: 32 },
    ],
  },
  {
    id: "action-5",
    name: "Action Page",
    icon: "⚡",
    description: "Hero panel + 4 small",
    panels: [
      { x: 0, y: 0, w: 100, h: 45 },
      { x: 0, y: 48, w: 24, h: 52 },
      { x: 26, y: 48, w: 24, h: 52 },
      { x: 52, y: 48, w: 24, h: 52 },
      { x: 78, y: 48, w: 22, h: 52 },
    ],
  },
  {
    id: "grid-9",
    name: "Grid 9",
    icon: "▦",
    description: "3×3 maximum density",
    panels: [
      { x: 0, y: 0, w: 31, h: 31 },
      { x: 34, y: 0, w: 32, h: 31 },
      { x: 68, y: 0, w: 32, h: 31 },
      { x: 0, y: 34, w: 31, h: 31 },
      { x: 34, y: 34, w: 32, h: 31 },
      { x: 68, y: 34, w: 32, h: 31 },
      { x: 0, y: 68, w: 31, h: 32 },
      { x: 34, y: 68, w: 32, h: 32 },
      { x: 68, y: 68, w: 32, h: 32 },
    ],
  },
];

export const ART_STYLES = [
  { id: "manga", label: "🌸 Manga", suffix: "manga style, clean linework, screentone shading, Japanese manga" },
  { id: "western", label: "💥 Western", suffix: "western comic book style, bold colors, dynamic poses, Marvel DC style" },
  { id: "webtoon", label: "📱 Webtoon", suffix: "Korean webtoon style, soft colors, beautiful art, manhwa" },
  { id: "chibi", label: "🎀 Chibi", suffix: "chibi art style, cute, big eyes, small body, kawaii" },
  { id: "realistic", label: "🎨 Graphic Novel", suffix: "graphic novel, realistic proportions, detailed shading, mature art" },
  { id: "noir", label: "🌑 Noir", suffix: "noir comic, black and white, high contrast, Frank Miller style" },
  { id: "retro", label: "📺 Retro", suffix: "retro comic, halftone dots, vintage comic book, golden age" },
  { id: "cyberpunk", label: "🤖 Cyberpunk", suffix: "cyberpunk manga, neon colors, futuristic, tech noir" },
];

export const GENRES = [
  { id: "action", label: "⚔️ Action" },
  { id: "romance", label: "💕 Romance" },
  { id: "horror", label: "👻 Horror" },
  { id: "comedy", label: "😄 Comedy" },
  { id: "scifi", label: "🚀 Sci-Fi" },
  { id: "fantasy", label: "🧙 Fantasy" },
  { id: "slice-of-life", label: "☕ Slice of Life" },
  { id: "thriller", label: "🔪 Thriller" },
  { id: "isekai", label: "🌀 Isekai" },
  { id: "mecha", label: "🤖 Mecha" },
];

export function createEmptyPage(pageNumber, layoutId = "manga-4") {
  const layout = LAYOUTS.find(l => l.id === layoutId) || LAYOUTS[4]; // default manga-4
  return {
    id: `page-${pageNumber}`,
    pageNumber,
    layoutId: layout.id,
    panels: layout.panels.map((p, i) => ({
      id: `page-${pageNumber}-panel-${i + 1}`,
      panelIndex: i + 1,
      x: p.x, y: p.y, w: p.w, h: p.h,
      scene: "",
      imageUrl: null,
      status: "empty",
      dialogue: "",
      bubbleStyle: "round",
      bubbleX: 50, bubbleY: 15,
      directorMeta: {},
    })),
  };
}

export function applyLayout(page, layoutId) {
  const layout = LAYOUTS.find(l => l.id === layoutId) || LAYOUTS[4];
  const newPanels = layout.panels.map((p, i) => {
    const existing = page.panels[i];
    return {
      id: `${page.id}-panel-${i + 1}`,
      panelIndex: i + 1,
      x: p.x, y: p.y, w: p.w, h: p.h,
      scene: existing?.scene || "",
      imageUrl: existing?.imageUrl || null,
      status: existing?.imageUrl ? "complete" : "empty",
      dialogue: existing?.dialogue || "",
      bubbleStyle: existing?.bubbleStyle || "round",
      bubbleX: existing?.bubbleX || 50,
      bubbleY: existing?.bubbleY || 15,
      directorMeta: existing?.directorMeta || {},
    };
  });
  return { ...page, layoutId, panels: newPanels };
}
