import React, { useMemo } from 'react';
import type { FlowGraph, FlowNode } from '../types/codelens';

interface FlowGraphSvgProps {
  graph: FlowGraph;
  activeNodeId?: string;
  onSelectNode: (node: FlowNode) => void;
}

const NODE_WIDTH = 210;
const NODE_HEIGHT = 56;
const H_GAP = 40;
const V_GAP = 54;
const PADDING = 28;

const KIND_BADGE: Record<FlowNode['kind'], string> = {
  start: 'START',
  process: 'STEP',
  condition: 'IF',
  loop: 'LOOP',
  call: 'CALL',
  return: 'RET',
  end: 'END',
};

interface PositionedNode {
  node: FlowNode;
  x: number;
  y: number;
  layer: number;
}

function layoutGraph(graph: FlowGraph): {
  positioned: Map<string, PositionedNode>;
  width: number;
  height: number;
} {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const n of graph.nodes) {
    inDegree.set(n.id, 0);
    adjacency.set(n.id, []);
  }
  for (const e of graph.edges) {
    if (!nodeMap.has(e.from) || !nodeMap.has(e.to) || e.from === e.to) continue;
    adjacency.get(e.from)!.push(e.to);
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
  }

  // BFS topological layering (cycle-safe)
  const layerMap = new Map<string, number>();
  const queue: string[] = [];
  for (const n of graph.nodes) {
    if ((inDegree.get(n.id) ?? 0) === 0) {
      queue.push(n.id);
      layerMap.set(n.id, 0);
    }
  }
  if (queue.length === 0 && graph.nodes.length > 0) {
    queue.push(graph.nodes[0].id);
    layerMap.set(graph.nodes[0].id, 0);
  }

  const visited = new Set<string>(queue);
  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    const currentLayer = layerMap.get(current) ?? 0;
    for (const next of adjacency.get(current) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        layerMap.set(next, currentLayer + 1);
        queue.push(next);
      }
    }
  }

  // Assign any disconnected nodes sequentially after existing layers
  let maxLayer = Math.max(0, ...Array.from(layerMap.values()));
  for (const n of graph.nodes) {
    if (!layerMap.has(n.id)) {
      maxLayer += 1;
      layerMap.set(n.id, maxLayer);
    }
  }

  const layers = new Map<number, FlowNode[]>();
  for (const n of graph.nodes) {
    const l = layerMap.get(n.id) ?? 0;
    const list = layers.get(l) ?? [];
    list.push(n);
    layers.set(l, list);
  }

  const maxCols = Math.max(1, ...Array.from(layers.values()).map((l) => l.length));
  const totalWidth = Math.max(
    NODE_WIDTH + PADDING * 2,
    maxCols * NODE_WIDTH + (maxCols - 1) * H_GAP + PADDING * 2
  );
  const sortedLayerIndices = Array.from(layers.keys()).sort((a, b) => a - b);
  const positioned = new Map<string, PositionedNode>();

  sortedLayerIndices.forEach((layerIdx, rowIdx) => {
    const rowNodes = layers.get(layerIdx) ?? [];
    const rowWidth = rowNodes.length * NODE_WIDTH + (rowNodes.length - 1) * H_GAP;
    const startX = (totalWidth - rowWidth) / 2;
    const y = PADDING + rowIdx * (NODE_HEIGHT + V_GAP);

    rowNodes.forEach((node, colIdx) => {
      positioned.set(node.id, {
        node,
        x: startX + colIdx * (NODE_WIDTH + H_GAP),
        y,
        layer: rowIdx,
      });
    });
  });

  const totalHeight =
    PADDING * 2 +
    sortedLayerIndices.length * NODE_HEIGHT +
    Math.max(0, sortedLayerIndices.length - 1) * V_GAP;

  return { positioned, width: totalWidth, height: totalHeight };
}

function truncateLabel(text: string, maxLen = 28): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

export const FlowGraphSvg: React.FC<FlowGraphSvgProps> = ({
  graph,
  activeNodeId,
  onSelectNode,
}) => {
  const { positioned, width, height } = useMemo(() => layoutGraph(graph), [graph]);

  return (
    <div className="overflow-auto rounded-md border border-editorial-border bg-editorial-paper/60 p-2 dark:border-editorial-darkBorder dark:bg-editorial-darkBg/50">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label="Interactive control-flow graph"
        className="mx-auto block max-w-full h-auto"
      >
        <defs>
          <marker
            id="codelens-arrow"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path
              d="M 0 1 L 10 5 L 0 9 z"
              className="fill-slate-400 dark:fill-slate-500"
            />
          </marker>
        </defs>

        {/* Directed Edges */}
        {graph.edges.map((edge, idx) => {
          const fromPos = positioned.get(edge.from);
          const toPos = positioned.get(edge.to);
          if (!fromPos || !toPos) return null;

          // Back-edge (loop) routes neatly around the right side
          const isBackEdge = toPos.layer <= fromPos.layer;
          let pathD: string;
          let labelX: number;
          let labelY: number;

          if (isBackEdge && edge.from !== edge.to) {
            const startX = fromPos.x + NODE_WIDTH;
            const startY = fromPos.y + NODE_HEIGHT / 2;
            const endX = toPos.x + NODE_WIDTH;
            const endY = toPos.y + NODE_HEIGHT / 2;
            const curveX = Math.max(startX, endX) + 26;
            pathD = `M ${startX} ${startY} C ${curveX} ${startY}, ${curveX} ${endY}, ${endX} ${endY}`;
            labelX = curveX - 2;
            labelY = (startY + endY) / 2;
          } else if (edge.from === edge.to) {
            const startX = fromPos.x + NODE_WIDTH;
            const startY = fromPos.y + 16;
            const endY = fromPos.y + NODE_HEIGHT - 16;
            pathD = `M ${startX} ${startY} C ${startX + 26} ${startY}, ${startX + 26} ${endY}, ${startX} ${endY}`;
            labelX = startX + 28;
            labelY = (startY + endY) / 2;
          } else {
            const x1 = fromPos.x + NODE_WIDTH / 2;
            const y1 = fromPos.y + NODE_HEIGHT;
            const x2 = toPos.x + NODE_WIDTH / 2;
            const y2 = toPos.y;
            const midY = (y1 + y2) / 2;
            pathD = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2 - 2}`;
            labelX = (x1 + x2) / 2;
            labelY = midY - 4;
          }

          return (
            <g key={`${edge.from}-${edge.to}-${idx}`}>
              <path
                d={pathD}
                fill="none"
                strokeWidth={1.5}
                markerEnd="url(#codelens-arrow)"
                className="stroke-slate-400 dark:stroke-slate-500"
              />
              {edge.label && (
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor="middle"
                  className="fill-slate-600 text-[10px] font-medium dark:fill-slate-400"
                >
                  {truncateLabel(edge.label, 14)}
                </text>
              )}
            </g>
          );
        })}

        {/* Nodes */}
        {Array.from(positioned.values()).map(({ node, x, y }) => {
          const isActive = activeNodeId === node.id;
          const fillClass =
            node.kind === 'condition'
              ? 'fill-amber-50 dark:fill-amber-950/50'
              : node.kind === 'loop'
                ? 'fill-emerald-50 dark:fill-emerald-950/50'
                : node.kind === 'start' || node.kind === 'end'
                  ? 'fill-slate-100 dark:fill-slate-800'
                  : 'fill-white dark:fill-slate-900';

          const strokeClass = isActive
            ? 'stroke-slate-900 dark:stroke-slate-100'
            : node.kind === 'condition'
              ? 'stroke-amber-400 dark:stroke-amber-700'
              : node.kind === 'loop'
                ? 'stroke-emerald-400 dark:stroke-emerald-700'
                : 'stroke-slate-300 dark:stroke-slate-700';

          return (
            <g
              key={node.id}
              transform={`translate(${x}, ${y})`}
              role="button"
              tabIndex={0}
              aria-label={`${node.kind}: ${node.label} (lines ${node.lineStart} to ${node.lineEnd})`}
              onClick={() => onSelectNode(node)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectNode(node);
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                width={NODE_WIDTH}
                height={NODE_HEIGHT}
                rx={node.kind === 'start' || node.kind === 'end' ? 18 : 6}
                strokeWidth={isActive ? 2.25 : 1.25}
                className={`${fillClass} ${strokeClass} transition-colors`}
              />
              <text
                x={10}
                y={18}
                className="fill-slate-500 font-mono text-[9.5px] font-semibold dark:fill-slate-400"
              >
                {KIND_BADGE[node.kind]}
              </text>
              <text
                x={NODE_WIDTH - 10}
                y={18}
                textAnchor="end"
                className="fill-slate-500 font-mono text-[9.5px] dark:fill-slate-400"
              >
                L{node.lineStart}
                {node.lineEnd !== node.lineStart ? `-${node.lineEnd}` : ''}
              </text>
              <text
                x={10}
                y={39}
                className="fill-slate-900 font-mono text-[11px] font-medium dark:fill-slate-100"
              >
                {truncateLabel(node.label, 27)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
