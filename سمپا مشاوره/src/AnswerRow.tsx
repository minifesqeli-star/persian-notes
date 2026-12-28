import { fa } from "./ui";

export function AnswerRow({
  index,
  value,
  missing = false,
  onChange,
}: {
  index: number;
  value: number;
  missing?: boolean;
  onChange: (index: number, value: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label={"سؤال " + fa(index + 1)}
      className="sheetRow"
      data-index={index}
      data-missing={missing}
    >
      <b aria-hidden="true">{fa(index + 1)}</b>
      {[1, 2, 3, 4].map((choice) => (
        <button
          type="button"
          key={choice}
          aria-label={"گزینه " + fa(choice)}
          aria-pressed={value === choice}
          onClick={() => onChange(index, value === choice ? 0 : choice)}
        >
          {fa(choice)}
        </button>
      ))}
    </div>
  );
}
