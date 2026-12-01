import { useMemo } from "react";
import type { Challenge, Room, SearchSession } from "../../../shared/types";
import { measureRoute } from "../lib/routeMetrics";
import { extractOpportunities } from "../../scoreboard";

function fmtPos(p: { x: number; y: number }) {
  return `${(p.x / 10).toFixed(1)} / ${(p.y / 10).toFixed(1)}`;
}

export function ReviewPanel({
  session,
  room,
  challenge,
  onReplay,
}: {
  session: SearchSession | null;
  room: Room;
  challenge: Challenge;
  onReplay: () => void;
}) {
  const opportunities = useMemo(
    () => (session ? extractOpportunities(session, challenge, room) : []),
    [session, challenge, room],
  );
  if (!session)
    return (
      <section className="card review-card empty-review">
        <div className="eyebrow">回顾 / REVIEW</div>
        <h2>
          搜索结束后
          <br />
          回看声迹。
        </h2>
        <p>路线会标出移动、线索出现与找到目标的位置。</p>
      </section>
    );
  const sounds = session.events.filter((e) => e.type === "sound");
  const metrics = measureRoute(session);
  const availableCount = opportunities.filter((o) => o.available).length;
  return (
    <section className="card review-card">
      <div className="card-heading">
        <div>
          <div className="eyebrow">
            搜索回顾 / {session.status === "won" ? "完成" : "结束"}
          </div>
          <h2>声迹档案</h2>
        </div>
        <button onClick={onReplay}>▷ 回放</button>
      </div>
      <div className="review-stats">
        <span>
          <b>{metrics.distance}</b>
          <small>空间单位</small>
        </span>
        <span>
          <b>{metrics.turns}</b>
          <small>次转向</small>
        </span>
        <span>
          <b>{sounds.length}</b>
          <small>次声音</small>
        </span>
      </div>
      <div className="sound-events">
        {sounds.slice(-4).map((e) => (
          <div key={e.id}>
            <span className="mono">{e.time.toFixed(1)}s</span>
            <i />
            {e.detail}
          </div>
        ))}
      </div>
      {opportunities.length > 0 && (
        <div className="opp-review">
          <div className="eyebrow">
            线索机会 · 可用 {availableCount}/{opportunities.length}
          </div>
          {opportunities.map((o, i) => (
            <div className="opp-item" key={o.targetId}>
              <div className="opp-head">
                <b>
                  #{i + 1} {o.targetName}
                </b>
                <span
                  className={
                    o.available
                      ? o.converted
                        ? "opp-tag done"
                        : "opp-tag open"
                      : "opp-tag off"
                  }
                >
                  {o.available
                    ? o.converted
                      ? "✓ 窗口内完成"
                      : "可用 · 错过"
                    : "不可用"}
                </span>
              </div>
              <div className="opp-sub mono">
                {o.clueTime.toFixed(1)}s 于 {fmtPos(o.cluePosition)}{" "}
                首次有效短音 · 窗口至 {o.windowEnd.toFixed(1)}s
              </div>
              <div className="opp-sub">{o.reason}</div>
              {o.converted && o.usedTime !== null && (
                <div className="opp-sub">
                  窗口内完成 · 用时 {o.usedTime.toFixed(1)} 秒
                </div>
              )}
              {!o.converted && o.available && (
                <div className="opp-sub">
                  {o.foundTime !== null
                    ? `${o.foundTime.toFixed(1)}s 才找到，晚到错过整个窗口，机会仍计入分母`
                    : "未在窗口内找到，机会保留在分母"}
                </div>
              )}
              {o.merged.length > 0 && (
                <div className="opp-merge">
                  ↳ 同一目标后续 {o.merged.length}{" "}
                  次有效短音并入本次机会（只计 1 次）· 合并于{" "}
                  {o.merged.map((m, j) => (
                    <span key={j}>
                      {m.time.toFixed(1)}s {fmtPos(m.position)}
                      {j < o.merged.length - 1 ? "、" : ""}
                    </span>
                  ))}
                </div>
              )}
              {o.muffled > 0 && (
                <div className="opp-sub">
                  另有 {o.muffled} 次隔断后的模糊短音，未计为有效线索
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
