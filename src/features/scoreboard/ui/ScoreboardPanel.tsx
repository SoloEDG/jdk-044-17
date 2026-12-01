import { useMemo } from "react";
import type { ArchivedSession, Challenge, Room } from "../../../shared/types";
import {
  buildRunScore,
  compareRuns,
  type RunScore,
} from "../model/scorecard";
import {
  WALK_ALLOWANCE,
  WALK_SPEED,
  type ClueOpportunity,
} from "../model/opportunities";

const STATUS_TEXT: Record<string, string> = {
  won: "完成",
  timeout: "超时",
  abandoned: "中止",
};

function pct(r: number | null) {
  return r === null ? "—" : `${Math.round(r * 100)}%`;
}

function fmtClock(ms: number) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function cellText(o: ClueOpportunity) {
  if (!o.available) return "— 不可用";
  if (o.converted && o.usedTime !== null) return `✓ ${o.usedTime.toFixed(1)}s`;
  return "✗ 错过";
}

function RunCard({ label, score }: { label: string; score: RunScore }) {
  const s = score.session;
  return (
    <div className="run-card">
      <div className="run-head">
        <b>{label}</b>
        <span>
          {STATUS_TEXT[s.status] ?? s.status} ·{" "}
          {fmtClock(s.endedAt ?? s.startedAt)}
        </span>
      </div>
      <div className="run-total">
        可用机会 {score.available} · 完成 {score.converted} · 完成率{" "}
        {pct(score.ratio)}
        {score.avgUsed !== null && ` · 平均用时 ${score.avgUsed.toFixed(1)}s`}
      </div>
      {score.opportunities.length === 0 ? (
        <div className="run-opp">
          <i className="off" />
          没有形成有效线索机会
        </div>
      ) : (
        score.opportunities.map((o) => (
          <div className="run-opp" key={o.targetId}>
            <i
              className={
                !o.available ? "off" : o.converted ? "done" : "miss"
              }
            />
            {o.targetName} ·{" "}
            {!o.available
              ? "不可用"
              : o.converted && o.usedTime !== null
                ? `窗口内完成 ${o.usedTime.toFixed(1)}s`
                : "错过窗口"}
          </div>
        ))
      )}
    </div>
  );
}

export function ScoreboardPanel({
  sessions,
  challenge,
  room,
  onClear,
}: {
  sessions: ArchivedSession[];
  challenge: Challenge;
  room: Room;
  onClear: () => void;
}) {
  const finished = useMemo(
    () =>
      sessions.filter(
        (s) => s.challengeId === challenge.id && s.status !== "active",
      ),
    [sessions, challenge.id],
  );
  const latest = finished.at(-1) ?? null;
  const previous = finished.length > 1 ? finished[finished.length - 2] : null;
  const scoreLatest = useMemo(
    () => (latest ? buildRunScore(latest, challenge, room) : null),
    [latest, challenge, room],
  );
  const scorePrevious = useMemo(
    () => (previous ? buildRunScore(previous, challenge, room) : null),
    [previous, challenge, room],
  );
  const comparison = useMemo(
    () =>
      scorePrevious && scoreLatest
        ? compareRuns(scorePrevious, scoreLatest)
        : null,
    [scorePrevious, scoreLatest],
  );
  if (finished.length === 0 || !scoreLatest)
    return (
      <section className="card scoreboard-card empty-review">
        <div className="eyebrow">成绩单 / SCORECARD</div>
        <h2>
          完成挑战后
          <br />
          按可用线索机会排名。
        </h2>
        <p>
          目标首次清晰短音后 {WALK_ALLOWANCE} 秒内能走到目标，计 1
          次可用机会；完成两局即可对比。
        </p>
      </section>
    );
  const labelA = `第 ${finished.length - 1} 局`;
  const labelB = `第 ${finished.length} 局`;
  let verdictText = "";
  if (comparison) {
    if (comparison.verdict === null) verdictText = comparison.note;
    else if (comparison.verdict === "tie")
      verdictText = `${labelA} 与 ${labelB} 在共有窗口上打平`;
    else {
      const win = comparison.verdict === "a" ? labelA : labelB;
      const w = comparison.verdict === "a" ? comparison.aShared : comparison.bShared;
      const l = comparison.verdict === "a" ? comparison.bShared : comparison.aShared;
      verdictText =
        w.ratio !== l.ratio
          ? `${win} 领先 · 共有窗口完成率 ${pct(w.ratio)} 对 ${pct(l.ratio)}`
          : `${win} 领先 · 完成率相同，平均用时 ${w.avgUsed?.toFixed(1)}s 对 ${l.avgUsed?.toFixed(1)}s`;
    }
  }
  return (
    <section className="card scoreboard-card">
      <div className="card-heading">
        <div>
          <div className="eyebrow">成绩单 / SCORECARD</div>
          <h2>可用线索机会排名</h2>
        </div>
        <span className="direction-readout">{finished.length} 局</span>
      </div>
      {comparison && (
        <div
          className={`verdict-banner ${
            comparison.verdict === null
              ? ""
              : comparison.verdict === "tie"
                ? "tie"
                : "lead"
          }`}
        >
          {verdictText}
        </div>
      )}
      {comparison && comparison.rows.length > 0 && (
        <div className="window-table">
          <div className="window-row window-head">
            <span>共有窗口</span>
            <span>{labelA}</span>
            <span>{labelB}</span>
          </div>
          {comparison.rows.map((r) => (
            <div className="window-row" key={r.targetId}>
              <span>{r.targetName}</span>
              <span>{cellText(r.a)}</span>
              <span>{cellText(r.b)}</span>
            </div>
          ))}
          <div className="window-row window-sum">
            <span>完成率 · 用时</span>
            <span>
              {pct(comparison.aShared.ratio)}
              {comparison.aShared.avgUsed !== null &&
                ` · ${comparison.aShared.avgUsed.toFixed(1)}s`}
            </span>
            <span>
              {pct(comparison.bShared.ratio)}
              {comparison.bShared.avgUsed !== null &&
                ` · ${comparison.bShared.avgUsed.toFixed(1)}s`}
            </span>
          </div>
        </div>
      )}
      <div className="run-scores">
        {scorePrevious && <RunCard label={labelA} score={scorePrevious} />}
        <RunCard label={labelB} score={scoreLatest} />
      </div>
      {!comparison && (
        <p className="caption">再完成一局，即可按共有机会窗口对比排名。</p>
      )}
      <p className="caption">
        规则：目标首次清晰短音后 {WALK_ALLOWANCE} 秒内（步速 {WALK_SPEED}{" "}
        单位/秒）能走到目标，计 1
        次可用机会；同一目标后续短音并入同一机会；窗口内找到计完成，晚到不剔出分母。
      </p>
      <div className="scoreboard-actions">
        <button onClick={onClear}>清除成绩记录</button>
      </div>
    </section>
  );
}
