import { proofCaption, type HealthReason, type HealthReport, type ResultsReport } from "@quorum/schema";
import {
  coverageCaption,
  healthLabel,
  reminderCaption,
  trailerCaption,
} from "./format";

type ResultsPanelProps = {
  health: HealthReport;
  results: ResultsReport;
};

export function ResultsPanel({ health, results }: ResultsPanelProps) {
  const { proof } = results;
  const caption = proofCaption(health.status, proof);
  const progress = proof.needed === 0 ? 0 : Math.min(1, proof.workPrompts / proof.needed);

  return (
    <section className="results" data-status={health.status} aria-labelledby="results-heading">
      <p className="eyebrow" id="results-heading">
        Results
      </p>
      <p className="results-status">{healthLabel(health.status)}</p>
      <p className="help">{caption}</p>
      {!proof.enough ? (
        <div
          className="results-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={proof.needed}
          aria-valuenow={proof.workPrompts}
          aria-label="Work prompts toward proof"
        >
          <i style={{ width: `${Math.max(proof.workPrompts > 0 ? 8 : 0, progress * 100)}%` }} />
        </div>
      ) : null}
      <dl className="results-meters" data-unproven={proof.enough ? undefined : "true"}>
        <div>
          <dt>Work prompts</dt>
          <dd>
            {proof.workPrompts}/{proof.needed}
          </dd>
        </div>
        <div>
          <dt>Consult trailers</dt>
          <dd>{trailerCaption(proof)}</dd>
        </div>
        {results.coverage.map((slice) => (
          <div key={slice.chipId}>
            <dt>{slice.label}</dt>
            <dd>{coverageCaption(slice, proof.enough)}</dd>
          </div>
        ))}
        <div>
          <dt>Reminders · {results.windowDays}d</dt>
          <dd>{reminderCaption(results.reminderRate, proof.enough)}</dd>
        </div>
        <div>
          <dt>Protocol misses · {results.windowDays}d</dt>
          <dd>{protocolMissCaption(results.protocolMisses, proof.enough)}</dd>
        </div>
      </dl>
    </section>
  );
}

function protocolMissCaption(misses: number, enough: boolean): string {
  if (misses === 0) return enough ? "None in the last 7 days." : "None yet";
  const line = String(misses);
  return enough ? line : `${line} — unproven`;
}

type SetupTodosProps = {
  reasons: HealthReason[];
};

export function SetupTodos({ reasons }: SetupTodosProps) {
  if (reasons.length === 0) return null;
  return (
    <section className="setup-todos" aria-labelledby="setup-todos-heading">
      <p className="eyebrow" id="setup-todos-heading">
        To do
      </p>
      <ul className="todo-list">
        {reasons.map((reason, index) => (
          <li key={`${reason.code}-${index}`}>
            <span className="todo-box" aria-hidden="true" />
            <span>{reason.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
