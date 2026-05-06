const BACKEND = typeof window !== "undefined" ? (window.__BACKEND_URL__ || "http://localhost:4000") : "http://localhost:4000";

// Parse AI Director response for comic pages
export function parseComicDirectorResponse(text) {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const result = { characters: [], style: "", pages: [] };

  // Extract characters
  const charLines = lines.filter(l => l.startsWith("CHARACTER"));
  charLines.forEach(l => {
    const match = l.match(/CHARACTER\s*(\d*)[\s:]+(.+)/i);
    if (match) result.characters.push({ id: `char-${match[1] || 1}`, description: match[2].trim() });
  });

  // Extract style
  const styleLine = lines.find(l => l.startsWith("STYLE:"));
  if (styleLine) result.style = styleLine.replace("STYLE:", "").trim();

  // Extract pages with panels
  let currentPage = null;
  for (const line of lines) {
    const pageMatch = line.match(/^PAGE\s*(\d+)/i);
    if (pageMatch) {
      if (currentPage) result.pages.push(currentPage);
      currentPage = { pageNumber: parseInt(pageMatch[1]), panels: [] };
      continue;
    }
    const panelMatch = line.match(/^PANEL\s*(\d+)[\s:]+(.+)/i);
    if (panelMatch && currentPage) {
      currentPage.panels.push({
        panelIndex: parseInt(panelMatch[1]),
        scene: panelMatch[2].trim(),
      });
    }
    // Also try "- " bullet format
    if (line.startsWith("- ") && currentPage) {
      currentPage.panels.push({
        panelIndex: currentPage.panels.length + 1,
        scene: line.slice(2).trim(),
      });
    }
  }
  if (currentPage) result.pages.push(currentPage);

  return result;
}

// Call the comic-specific AI Director
export async function callComicDirector(story, pageCount, genre, artStyle) {
  const res = await fetch(`${BACKEND}/api/v1/ai/comic-director`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ story, pageCount, genre, artStyle }),
  });
  if (!res.ok) {
    // Fallback: use the regular story director
    const fallbackRes = await fetch(`${BACKEND}/api/v1/ai/story-director`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ script: story, style: artStyle }),
    });
    const fallbackData = await fallbackRes.json();
    return fallbackData.optimized || story;
  }
  const data = await res.json();
  return data.optimized || story;
}

// Save project to localStorage
export function saveProject(project) {
  localStorage.setItem(`comic_project_${project.id}`, JSON.stringify(project));
  // Save project list
  const list = JSON.parse(localStorage.getItem("comic_projects") || "[]");
  if (!list.find(p => p.id === project.id)) {
    list.push({ id: project.id, title: project.title, updatedAt: Date.now() });
    localStorage.setItem("comic_projects", JSON.stringify(list));
  }
}

// Load project from localStorage
export function loadProject(projectId) {
  const raw = localStorage.getItem(`comic_project_${projectId}`);
  return raw ? JSON.parse(raw) : null;
}

export function generateProjectId() {
  return `comic-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
