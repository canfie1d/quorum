import type { ResultsReport } from "@table/schema";
import { pct, rate } from "./format";

type Props = {
  results: ResultsReport;
};

export function ResultsStrip({ results }: Props) {
  const reminderDen = results.reminderRate.opportunities;
  const reminder = results.reminderRate.reminders;
  const a11y = results.coverage.find((c) => c.chipId === "a11y");
  const a11yAfter = results.afterCoverage.find((c) => c.chipId === "a11y");
  const a11yBefore = results.baselineCoverage.find((c) => c.chipId === "a11y");
  return (
    <dl className="results">
      <div>
        <dt>Reminder rate</dt>
        <dd>{rate(reminder, reminderDen)}</dd>
        <div className="sub">Hired concern named after a skip · last {results.windowDays}d</div>
      </div>
      <div>
        <dt>a11y coverage</dt>
        <dd>{a11y ? pct(a11y.considered, a11y.applicable) : "—"}</dd>
        <div className="sub">
          {a11y ? `${a11y.considered}/${a11y.applicable} UI-ish prompts considered a11y` : "Hire a11y to measure"}
        </div>
      </div>
      <div>
        <dt>Before vs after seats</dt>
        <dd>
          {a11yBefore ? pct(a11yBefore.considered, a11yBefore.applicable) : "—"}
          {" → "}
          {a11yAfter ? pct(a11yAfter.considered, a11yAfter.applicable) : "—"}
        </dd>
        <div className="sub">Baseline vs after seats activated. Not tokens, not speed.</div>
      </div>
      <div>
        <dt>Per seat (7d)</dt>
        <dd style={{ fontSize: 14, fontFamily: "var(--sans)" }}>
          {results.seats.length === 0
            ? "—"
            : results.seats
                .map(
                  (s) =>
                    `${s.name} ${s.considered} used / ${s.skipped} skip` +
                    (s.skipMarkedWrong ? ` / ${s.skipMarkedWrong} wrong` : ""),
                )
                .join(" · ")}
        </dd>
        <div className="sub">{results.protocolMisses} protocol misses on work prompts</div>
      </div>
    </dl>
  );
}
