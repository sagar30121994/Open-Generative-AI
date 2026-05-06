// Layout and utility functions for the storyboard canvas

const NODE_WIDTH = 420;
const NODE_HEIGHT = 380;
const GAP_X = 60;
const GAP_Y = 40;
const COLS = 3;

// Generate auto-layout positions for nodes in a grid
export function layoutNodes(count) {
  const positions = [];
  for (let i = 0; i < count; i++) {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    positions.push({
      x: col * (NODE_WIDTH + GAP_X),
      y: row * (NODE_HEIGHT + GAP_Y),
    });
  }
  return positions;
}

// Create nodes from scenes array
export function scenesToNodes(scenes, existingNodes = []) {
  const positions = layoutNodes(scenes.length);
  return scenes.map((scene, i) => {
    const existing = existingNodes.find(n => n.id === `frame-${i + 1}`);
    return {
      id: `frame-${i + 1}`,
      type: "storyboardFrame",
      position: existing?.position || positions[i],
      data: {
        index: i + 1,
        scene: scene,
        imageUrl: existing?.data?.imageUrl || null,
        status: existing?.data?.imageUrl ? "complete" : "empty",
        model: existing?.data?.model || "",
        aspectRatio: "16:9",
      },
    };
  });
}

// Create edges connecting sequential frames
export function createEdges(nodeCount) {
  const edges = [];
  for (let i = 0; i < nodeCount - 1; i++) {
    edges.push({
      id: `edge-${i + 1}-${i + 2}`,
      source: `frame-${i + 1}`,
      target: `frame-${i + 2}`,
      type: "smoothstep",
      animated: true,
      style: { stroke: "#d9ff0040", strokeWidth: 2 },
    });
  }
  return edges;
}

// Create a new empty node at the end
export function createEmptyNode(index, position) {
  return {
    id: `frame-${index}`,
    type: "storyboardFrame",
    position: position || layoutNodes(index)[index - 1],
    data: {
      index,
      scene: "",
      imageUrl: null,
      status: "empty",
      model: "",
      aspectRatio: "16:9",
    },
  };
}

export { NODE_WIDTH, NODE_HEIGHT, COLS };
