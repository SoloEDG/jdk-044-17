import type { Point, Wall } from "../../../shared/types";
import {
  distance,
  pathBlocked,
  pointSegmentDistance,
} from "../../../shared/geometry";

const CLEARANCE = 21; // 略大于移动碰撞半径 19，保证算出的路径真能走
const EPS = 0.5; // 墙体沿走向微延长，堵住相邻墙共享端点处的墙角渗漏

/**
 * 可视图最短步行距离：起点、终点与每堵实心墙端点两侧的安全点互为节点，
 * 凡不被墙体（关着的门也算墙）截断的连线都是边，跑 Dijkstra。
 * 返回 Infinity 表示在当时的开门状态下走不到。
 */
export function walkDistance(from: Point, to: Point, walls: Wall[]): number {
  const original = walls.filter((w) => !(w.door && w.open));
  const solid = original.map((w) => {
    const dx = w.b.x - w.a.x,
      dy = w.b.y - w.a.y,
      len = Math.hypot(dx, dy) || 1,
      ex = (dx / len) * EPS,
      ey = (dy / len) * EPS;
    return {
      ...w,
      a: { x: w.a.x - ex, y: w.a.y - ey },
      b: { x: w.b.x + ex, y: w.b.y + ey },
    };
  });
  if (!pathBlocked(from, to, solid)) return distance(from, to);
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const w of original) {
    minX = Math.min(minX, w.a.x, w.b.x);
    minY = Math.min(minY, w.a.y, w.b.y);
    maxX = Math.max(maxX, w.a.x, w.b.x);
    maxY = Math.max(maxY, w.a.y, w.b.y);
  }
  const nodes: Point[] = [from, to];
  for (const w of original) {
    const dx = w.b.x - w.a.x,
      dy = w.b.y - w.a.y,
      len = Math.hypot(dx, dy) || 1,
      nx = (-dy / len) * CLEARANCE,
      ny = (dx / len) * CLEARANCE;
    for (const p of [w.a, w.b])
      for (const s of [1, -1]) {
        const q = { x: p.x + nx * s, y: p.y + ny * s };
        // 只保留房间外框以内、且没有坐上其他墙体的节点，
        // 防止路径从墙外绕行或沿墙线端点渗漏
        if (
          q.x > minX + 1 &&
          q.x < maxX - 1 &&
          q.y > minY + 1 &&
          q.y < maxY - 1 &&
          solid.every((v) => pointSegmentDistance(q, v.a, v.b) >= 2)
        )
          nodes.push(q);
      }
  }
  const n = nodes.length,
    dist = new Array<number>(n).fill(Infinity),
    done = new Array<boolean>(n).fill(false);
  dist[0] = 0;
  for (;;) {
    let u = -1,
      best = Infinity;
    for (let i = 0; i < n; i++)
      if (!done[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    if (u === -1 || u === 1) break;
    done[u] = true;
    for (let v = 0; v < n; v++) {
      if (done[v] || v === u) continue;
      if (pathBlocked(nodes[u], nodes[v], solid)) continue;
      const d = dist[u] + distance(nodes[u], nodes[v]);
      if (d < dist[v]) dist[v] = d;
    }
  }
  return dist[1];
}
