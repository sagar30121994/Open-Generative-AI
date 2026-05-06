// Canvas utilities for Drama Studio: layout, edge generation, helpers.

const COL_WIDTH = 320;
const ROW_HEIGHT = 280;
const COLS = 4;
const TAKE_OFFSET_X = 320;

// Auto-layout positions for scenes — left-to-right, wrapping into rows
export function layoutNodes(count) {
  const positions = [];
  for (let i = 0; i < count; i++) {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    positions.push({
      x: col * COL_WIDTH,
      y: row * ROW_HEIGHT,
    });
  }
  return positions;
}

// Convert project.scenes → ReactFlow nodes
export function scenesToDramaNodes(scenes, characters = []) {
  return scenes.map((scene, i) => {
    const position = scene.position || layoutNodes(scenes.length)[i];
    const charObjs = (scene.characters || [])
      .map((charRef) => characters.find((c) => c.id === charRef || c.name === charRef))
      .filter(Boolean);

    return {
      id: `node-${scene.id}`,
      type: "dramaScene",
      position,
      data: {
        sceneId: scene.id,
        sceneNumber: scene.sceneNumber,
        description: scene.description || "",
        location: scene.location || "",
        status: scene.status || "script",
        storyboardImage: scene.storyboardImage || null,
        videoClip: scene.videoClip || null,
        lipSyncClip: scene.lipSyncClip || null,
        audioFile: scene.audioFile || null,
        directorNotes: scene.directorNotes || {},
        characterIds: scene.characters || [],
        characters: charObjs,
        perSceneSettings: scene.perSceneSettings || {},
        takeGroupId: scene.takeGroupId || null,
        isCanonicalTake: scene.isCanonicalTake !== false, // default true
        dialogue: scene.dialogue || [],
      },
    };
  });
}

// Edges connect canonical scenes left→right by canvas X position
export function createSceneEdges(scenes, nodes) {
  if (nodes.length < 2) return [];
  // Order by X then Y
  const ordered = [...nodes].sort((a, b) => {
    if (Math.abs(a.position.y - b.position.y) > 50) return a.position.y - b.position.y;
    return a.position.x - b.position.x;
  });
  // Filter to canonical takes only
  const canonical = ordered.filter((n) => n.data.isCanonicalTake);
  const edges = [];
  for (let i = 0; i < canonical.length - 1; i++) {
    const from = canonical[i];
    const to = canonical[i + 1];
    const transition = from.data.directorNotes?.transitionOut || "Cut";
    edges.push({
      id: `edge-${from.id}-${to.id}`,
      source: from.id,
      target: to.id,
      type: "smoothstep",
      animated: true,
      label: transition,
      labelStyle: { fill: "#d9ff00", fontSize: 10, fontWeight: 600 },
      labelBgStyle: { fill: "#0a0a0a", opacity: 0.8 },
      style: { stroke: "#d9ff0040", strokeWidth: 2 },
    });
  }
  return edges;
}

// Position for a new scene: append to end
export function nextScenePosition(existingNodes) {
  if (!existingNodes.length) return { x: 0, y: 0 };
  const positions = layoutNodes(existingNodes.length + 1);
  return positions[existingNodes.length];
}

// Take siblings: same Y as parent, offset to the right
export function takePosition(parentPosition, takeIndex) {
  return {
    x: parentPosition.x + TAKE_OFFSET_X * takeIndex,
    y: parentPosition.y + 40, // slightly down so it's visually obviously a sibling
  };
}

export { COL_WIDTH, ROW_HEIGHT, COLS };
