import type { Challenge, Room, SearchSession } from "../../../shared/types";
import {
  extractOpportunities,
  type ClueOpportunity,
} from "./opportunities";

export interface ScoreSummary {
  /** 可用机会数（分母）。 */
  available: number;
  /** 窗口内完成数（分子）。 */
  converted: number;
  /** 完成比例 converted / available；没有可用机会时为 null。 */
  ratio: number | null;
  /** 窗口内完成的平均用时（秒）。 */
  avgUsed: number | null;
}

export interface RunScore extends ScoreSummary {
  session: SearchSession;
  opportunities: ClueOpportunity[];
}

function summarize(opps: ClueOpportunity[]): ScoreSummary {
  const avail = opps.filter((o) => o.available);
  const conv = avail.filter((o) => o.converted);
  const used = conv.map((o) => o.usedTime ?? 0);
  return {
    available: avail.length,
    converted: conv.length,
    ratio: avail.length ? conv.length / avail.length : null,
    avgUsed: used.length
      ? used.reduce((a, b) => a + b, 0) / used.length
      : null,
  };
}

export function buildRunScore(
  session: SearchSession,
  challenge: Challenge,
  room: Room,
): RunScore {
  const opportunities = extractOpportunities(session, challenge, room);
  return { session, opportunities, ...summarize(opportunities) };
}

export interface SharedRow {
  targetId: string;
  targetName: string;
  a: ClueOpportunity;
  b: ClueOpportunity;
}

export interface Comparison {
  /** 两局共有的目标与机会窗口。 */
  rows: SharedRow[];
  /** 各自在共有窗口上的完成比例与用时。 */
  aShared: ScoreSummary;
  bShared: ScoreSummary;
  /** 领先方；null 表示没有共同窗口，只给各自成绩。 */
  verdict: "a" | "b" | "tie" | null;
  note: string;
}

/**
 * 两局对比：先取两局共有的目标和机会窗口，
 * 再比较窗口内完成的比例和用时；没有共同窗口时只给各自成绩。
 */
export function compareRuns(a: RunScore, b: RunScore): Comparison {
  const rows: SharedRow[] = [];
  for (const oa of a.opportunities) {
    const ob = b.opportunities.find((o) => o.targetId === oa.targetId);
    if (ob)
      rows.push({
        targetId: oa.targetId,
        targetName: oa.targetName,
        a: oa,
        b: ob,
      });
  }
  const aShared = summarize(rows.map((r) => r.a));
  const bShared = summarize(rows.map((r) => r.b));
  if (rows.length === 0)
    return {
      rows,
      aShared,
      bShared,
      verdict: null,
      note: "两局没有共同的机会窗口，只列各自成绩。",
    };
  if (aShared.ratio === null || bShared.ratio === null)
    return {
      rows,
      aShared,
      bShared,
      verdict: null,
      note: "共有窗口里缺少可用机会，无法公平比较，只列各自成绩。",
    };
  if (aShared.ratio !== bShared.ratio)
    return {
      rows,
      aShared,
      bShared,
      verdict: aShared.ratio > bShared.ratio ? "a" : "b",
      note: "",
    };
  if (
    aShared.avgUsed !== null &&
    bShared.avgUsed !== null &&
    aShared.avgUsed !== bShared.avgUsed
  )
    return {
      rows,
      aShared,
      bShared,
      verdict: aShared.avgUsed < bShared.avgUsed ? "a" : "b",
      note: "",
    };
  return { rows, aShared, bShared, verdict: "tie", note: "" };
}
