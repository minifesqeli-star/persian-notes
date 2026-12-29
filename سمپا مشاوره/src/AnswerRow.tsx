import { fa } from "./ui";

export function AnswerRow({
  index,
  value,
  missing = false,
  onChange,
  extra,
}: {
  index: number;
  value: number;
  missing?: boolean;
  onChange: (index: number, value: number) => void;
  extra?:"key"|"blank";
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
      {extra==="blank"?<button type="button" aria-label="نزده" aria-pressed={value===0} onClick={()=>onChange(index,0)}>—</button>:extra==="key"?<span aria-label={value?"کلید وارد شده":"کلید وارد نشده"}>{value?"✓":"—"}</span>:null}
    </div>
  );
}

// The result/answer-sheet/analysis views share a purely visual score strip.
export function ScoreStrip({score}:{score:{correct:number;wrong:number;blank:number}}){return <span className="resultStrip" aria-hidden="true"><span style={{flex:score.correct}}/><span style={{flex:score.wrong}}/><span style={{flex:score.blank}}/></span>}
