import { useState } from "react";
import type { Occupation } from "@table/schema";
import { INTERVIEW_QUESTIONS, type InterviewAnswers, type SuggestedSeat } from "@table/catalog";
import { suggestInterview } from "./api";

const emptyAnswers = (): InterviewAnswers => ({
  product: "",
  title: "",
  occupation: "frontend",
  done: "",
  decideVsDelegate: "",
  conflictPolicy: "",
  voice: "",
  nonNegotiables: [],
});

type Props = {
  onClose: () => void;
  onApplyManager: (
    manager: SuggestedSeat extends never ? never : Awaited<ReturnType<typeof suggestInterview>>["manager"],
    project: Awaited<ReturnType<typeof suggestInterview>>["project"],
  ) => Promise<void>;
  onAcceptSeat: (seat: SuggestedSeat["seat"]) => Promise<void>;
};

export function Interview({ onClose, onApplyManager, onAcceptSeat }: Props) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<InterviewAnswers>(emptyAnswers);
  const [listText, setListText] = useState("");
  const [result, setResult] = useState<Awaited<ReturnType<typeof suggestInterview>> | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [rejected, setRejected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const question = INTERVIEW_QUESTIONS[step];

  async function finish() {
    const payload: InterviewAnswers = {
      ...answers,
      nonNegotiables: listText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    setBusy(true);
    try {
      const suggested = await suggestInterview(payload);
      setResult(suggested);
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="overlay" role="dialog" aria-label="Interview suggestions">
        <div className="sheet">
          <p className="eyebrow">Interview</p>
          <h2 className="q-prompt">Suggested seats — accept or pass</h2>
          <p className="help">
            The brief is written. Nothing is hired until you accept. Gold-path a11y is the one to sit if this
            is a UI project.
          </p>
          <div className="row-actions">
            <button
              type="button"
              className="solid-btn"
              onClick={() => void onApplyManager(result.manager, result.project)}
            >
              Write manager brief
            </button>
          </div>
          {result.suggestions.map((item) => {
            const done = accepted.has(item.seat.id) || rejected.has(item.seat.id);
            return (
              <div key={item.seat.id} className={`suggest-card ${item.goldPath ? "gold" : ""}`}>
                <p className="eyebrow">
                  {item.seat.placement} · {item.goldPath ? "gold path" : item.seat.jobChip}
                </p>
                <h3 style={{ fontFamily: "var(--serif)", margin: "0 0 6px" }}>{item.seat.name}</h3>
                <p className="help">{item.why}</p>
                <p className="help">{item.seat.whenToConsider}</p>
                {done ? (
                  <p className="help">{accepted.has(item.seat.id) ? "Accepted." : "Passed."}</p>
                ) : (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="solid-btn"
                      onClick={() => {
                        void onAcceptSeat(item.seat).then(() =>
                          setAccepted((s) => new Set(s).add(item.seat.id)),
                        );
                      }}
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() => setRejected((s) => new Set(s).add(item.seat.id))}
                    >
                      Pass
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          <div className="row-actions">
            <button type="button" className="text-btn" onClick={onClose}>
              Back to the table
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!question) return null;

  return (
    <div className="overlay" role="dialog" aria-label="Job interview">
      <div className="sheet">
        <p className="eyebrow">Optional interview</p>
        <div className="progress" aria-hidden="true">
          {INTERVIEW_QUESTIONS.map((q, i) => (
            <span key={q.id} className={i <= step ? "on" : ""} />
          ))}
        </div>
        <h2 className="q-prompt">{question.prompt}</h2>
        <p className="help">{question.hint}</p>
        {question.kind === "occupation" ? (
          <div className="row-actions">
            {(["frontend", "engineering", "other"] as Occupation[]).map((occ) => (
              <button
                key={occ}
                type="button"
                className={answers.occupation === occ ? "solid-btn" : "ghost-btn"}
                onClick={() => setAnswers((a) => ({ ...a, occupation: occ }))}
              >
                {occ}
              </button>
            ))}
          </div>
        ) : question.kind === "list" ? (
          <textarea className="search" value={listText} onChange={(e) => setListText(e.target.value)} rows={5} />
        ) : (
          <textarea
            className="search"
            value={textValue(answers, question.id)}
            onChange={(e) => setAnswers((a) => withText(a, question.id, e.target.value))}
            rows={4}
          />
        )}
        <div className="row-actions">
          <button type="button" className="text-btn" onClick={onClose}>
            Cancel
          </button>
          {step > 0 ? (
            <button type="button" className="ghost-btn" onClick={() => setStep((s) => s - 1)}>
              Back
            </button>
          ) : null}
          {step < INTERVIEW_QUESTIONS.length - 1 ? (
            <button type="button" className="solid-btn" onClick={() => setStep((s) => s + 1)}>
              Next
            </button>
          ) : (
            <button type="button" className="solid-btn" disabled={busy} onClick={() => void finish()}>
              {busy ? "Thinking…" : "Suggest seats"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function textValue(answers: InterviewAnswers, id: string): string {
  if (id === "product") return answers.product;
  if (id === "title") return answers.title;
  if (id === "done") return answers.done;
  if (id === "decideVsDelegate") return answers.decideVsDelegate;
  if (id === "conflictPolicy") return answers.conflictPolicy;
  if (id === "voice") return answers.voice;
  return "";
}

function withText(answers: InterviewAnswers, id: string, value: string): InterviewAnswers {
  switch (id) {
    case "product":
      return { ...answers, product: value };
    case "title":
      return { ...answers, title: value };
    case "done":
      return { ...answers, done: value };
    case "decideVsDelegate":
      return { ...answers, decideVsDelegate: value };
    case "conflictPolicy":
      return { ...answers, conflictPolicy: value };
    case "voice":
      return { ...answers, voice: value };
    default:
      return answers;
  }
}
