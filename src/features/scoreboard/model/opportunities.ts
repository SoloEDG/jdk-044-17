import type {
  Challenge,
  Point,
  Room,
  SearchEvent,
  SearchSession,
} from "../../../shared/types";
import { walkDistance } from "../lib/walkPath";

/** 步速：空间单位 / 秒，约等于每秒一次键盘位移。 */
export const WALK_SPEED = 180;
/** 规定的行走时间：首次有效短音后，允许走到目标的秒数。 */
export const WALK_ALLOWANCE = 6;

export interface ClueOpportunity {
  targetId: string;
  targetName: string;
  /** 首次有效短音时刻（秒），机会从这里起算。 */
  clueTime: number;
  /** 机会窗口终点 = clueTime + 规定的行走时间。 */
  windowEnd: number;
  /** 首次有效短音时玩家所在位置。 */
  cluePosition: Point;
  /** 首次有效短音时的真实开门状态（无门则为 null）。 */
  doorOpen: boolean | null;
  /** 按当时开门状态预计的步行时间（秒），走不到为 Infinity。 */
  walkTime: number;
  /** 可用 = 当时确实能在规定行走时间内接触目标（或实际已在窗口内完成）。 */
  available: boolean;
  /** 结合当时开门状态的可用性解释。 */
  reason: string;
  /** 窗口内完成。 */
  converted: boolean;
  /** 窗口内完成用时（秒）。 */
  usedTime: number | null;
  /** 实际找到时刻（秒），未找到为 null。 */
  foundTime: number | null;
  /** 并入本次机会的后续有效短音：机会合并发生的位置与时刻。 */
  merged: { time: number; position: Point }[];
  /** 被跳过的隔断模糊短音数量（不计有效线索）。 */
  muffled: number;
}

/** 有效短音 = 当时清晰听到的短音；隔断后模糊的短音不算有效线索。 */
const isValidBeep = (e: SearchEvent) => e.detail.includes("清晰");

function doorToggles(session: SearchSession) {
  return session.events
    .filter((e) => e.type === "move" && e.detail.includes("隔断门"))
    .sort((a, b) => a.time - b.time);
}

/**
 * 会话开始时的开门状态：优先用存档时的快照，
 * 否则由当前房间状态与本次会话的开关门记录反推。
 */
export function sessionDoorStart(
  session: SearchSession,
  room: Room,
): boolean | null {
  const door = room.walls.find((w) => w.door);
  if (!door) return null;
  const archived = (session as { doorOpenAtStart?: boolean }).doorOpenAtStart;
  if (typeof archived === "boolean") return archived;
  return doorToggles(session).length % 2 === 1 ? !door.open : door.open;
}

/** 时刻 t 的真实开门状态。 */
function doorOpenAt(
  session: SearchSession,
  room: Room,
  t: number,
): boolean | null {
  const start = sessionDoorStart(session, room);
  if (start === null) return null;
  const flips = doorToggles(session).filter((e) => e.time <= t).length;
  return flips % 2 === 1 ? !start : start;
}

/**
 * 从一局会话中提取线索机会：每个目标只锚定一次机会，
 * 同一目标的后续有效短音全部并入，不重复计数。
 */
export function extractOpportunities(
  session: SearchSession,
  challenge: Challenge,
  room: Room,
): ClueOpportunity[] {
  const foundEvents = session.events.filter(
    (e) => e.type === "found" && e.sourceId,
  );
  const result: ClueOpportunity[] = [];
  for (const targetId of challenge.targetIds) {
    const source = room.sources.find((s) => s.id === targetId);
    if (!source) continue;
    const found = foundEvents.find((e) => e.sourceId === targetId) ?? null;
    const beeps = session.events
      .filter(
        (e) =>
          e.type === "sound" &&
          e.sourceId === targetId &&
          (!found || e.time <= found.time),
      )
      .sort((a, b) => a.time - b.time);
    const valid = beeps.filter(isValidBeep);
    const muffled = beeps.length - valid.length;
    if (valid.length === 0) continue; // 没有有效短音 → 没有形成机会
    const anchor = valid[0];
    const clueTime = anchor.time;
    const windowEnd = clueTime + WALK_ALLOWANCE;
    const open = doorOpenAt(session, room, clueTime);
    const walls = room.walls.map((w) =>
      w.door && open !== null ? { ...w, open } : w,
    );
    const walk = walkDistance(anchor.position, source.position, walls);
    const walkTime = walk / WALK_SPEED;
    const foundTime = found ? found.time : null;
    const converted = foundTime !== null && foundTime <= windowEnd;
    const reachable = Number.isFinite(walk);
    const doorText =
      open === null ? "" : open ? "当时木门开着，" : "当时木门关着，";
    let available = reachable && walkTime <= WALK_ALLOWANCE;
    let reason: string;
    if (!available && converted) {
      available = true;
      reason = `${doorText}实际在窗口内完成，机会成立`;
    } else if (!reachable) {
      reason = `${doorText}路径被隔断，走不到目标一侧`;
    } else if (walkTime > WALK_ALLOWANCE) {
      reason = `${doorText}步行约需 ${walkTime.toFixed(1)} 秒，超过规定的 ${WALK_ALLOWANCE} 秒`;
    } else {
      reason = `${doorText}步行约 ${walkTime.toFixed(1)} 秒可达`;
    }
    result.push({
      targetId,
      targetName: source.name,
      clueTime,
      windowEnd,
      cluePosition: { ...anchor.position },
      doorOpen: open,
      walkTime,
      available,
      reason,
      converted,
      usedTime: converted && foundTime !== null ? foundTime - clueTime : null,
      foundTime,
      merged: valid
        .slice(1)
        .map((e) => ({ time: e.time, position: { ...e.position } })),
      muffled,
    });
  }
  return result.sort((a, b) => a.clueTime - b.clueTime);
}
