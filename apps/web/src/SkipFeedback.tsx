import type { ResultsReport } from "@quorum/schema";

type Props = {
  pending: ResultsReport["pendingSkipFeedback"];
  seatName: (id: string) => string;
  onAnswer: (item: ResultsReport["pendingSkipFeedback"][number], markedWrong: boolean) => void;
};

export function SkipFeedback({ pending, seatName, onAnswer }: Props) {
  const first = pending[0];
  if (!first) return null;
  const name = seatName(first.seatId);
  const reason = first.reason || "no reason";
  return (
    <div className="skip-banner" role="status">
      <div>
        Skipped {name} — {reason}. Right?
      </div>
      <div className="row-actions" style={{ marginTop: 0 }}>
        <button type="button" className="solid-btn" onClick={() => onAnswer(first, false)}>
          Yes
        </button>
        <button type="button" className="ghost-btn" onClick={() => onAnswer(first, true)}>
          No, that’s wrong
        </button>
      </div>
    </div>
  );
}
