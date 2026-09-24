import { useEffect, useRef, useState } from "react";
import {
  INTERVIEW_MAX_TURNS,
  answerInterview,
  startInterview,
  type InterviewResult,
  type InterviewSubject,
} from "@quorum/catalog";
import { continueInterview } from "./api";

type Props = {
  subject: InterviewSubject;
  onComplete: (result: InterviewResult) => void;
};

export function Interview({ subject, onComplete }: Props) {
  const [state, setState] = useState(() => startInterview(subject));
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (state.status !== "thinking") return;
    let cancel = false;
    setError(null);
    continueInterview(state)
      .then((next) => {
        if (cancel) return;
        setState(next);
        if (next.status === "complete" && next.result) onCompleteRef.current(next.result);
      })
      .catch((err: unknown) => {
        if (cancel) return;
        setError(err instanceof Error ? err.message : "The interviewer didn't answer.");
      });
    return () => {
      cancel = true;
    };
  }, [state, retry]);

  function pick(choiceId: string) {
    setState(answerInterview(state, choiceId));
  }

  const questionNumber = Math.min(state.turnCount + 1, state.maxTurns);
  const current = state.current;

  return (
    <>
      <p className="eyebrow">Interview · {questionNumber} of {INTERVIEW_MAX_TURNS}</p>
      <div className="progress" aria-hidden="true">
        {Array.from({ length: INTERVIEW_MAX_TURNS }, (_, i) => (
          <span key={i} className={i < questionNumber ? "on" : ""} />
        ))}
      </div>
      {state.history.length > 0 ? (
        <ol className="interview-log">
          {state.history.map((turn, i) => (
            <li key={`${turn.choiceLabel}-${i}`}>
              <p className="log-agent">{turn.agentText}</p>
              <p className="log-you">{turn.choiceLabel}</p>
            </li>
          ))}
        </ol>
      ) : null}
      {current ? (
        <>
          <h2 className="q-prompt">{current.agentText}</h2>
          <div className="choice-stack">
            {current.options.map((opt) => (
              <button key={opt.id} type="button" className="choice-btn" onClick={() => pick(opt.id)}>
                {opt.label}
              </button>
            ))}
          </div>
        </>
      ) : error ? (
        <>
          <p className="help interview-error" role="alert">{error}</p>
          <div className="choice-stack">
            <button type="button" className="choice-btn" onClick={() => setRetry((n) => n + 1)}>
              Try again
            </button>
          </div>
        </>
      ) : (
        <p className="help" aria-live="polite">
          Asking…
        </p>
      )}
    </>
  );
}
