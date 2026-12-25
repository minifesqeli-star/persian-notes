import { LockKeyholeIcon, CheckCircleIcon } from "@solar-icons/react/bold-duotone";
import { fa } from "./ui";
import { journeySteps, type JourneyAction, purchaseJourney } from "../purchaseJourney";

type View = ReturnType<typeof purchaseJourney>;
// Only rendered by the future verified V2 adapter. Not wired to legacy Desk.
export function PurchaseJourney({ view, onAction }: { view: View; onAction: (action: JourneyAction) => void }) {
  return (
    <section className="panel stack profileForm purchaseJourney" aria-labelledby="purchase-journey-title">
      <header>
        <h2 id="purchase-journey-title">{view.title}</h2>
        <p role="status">{view.description}</p>
      </header>
      <ol className="profileSteps" aria-label="مراحل شروع مشاوره">
        {journeySteps.map((label, index) => (
          <li key={label} data-complete={index < view.currentStep || undefined} aria-current={index === view.currentStep ? "step" : undefined}>
            {index < view.currentStep ? <span><CheckCircleIcon aria-hidden /></span> : <span>{fa(index+1)}</span>}
            {label}
          </li>
        ))}
      </ol>
      {!view.profileUnlocked && (
        <div className="row"><LockKeyholeIcon aria-hidden /><small>فرم کامل پرونده در این مرحله باز نیست.</small></div>
      )}
      {!view.counselorUnlocked && view.currentStep < 3 && (
        <div className="row"><LockKeyholeIcon aria-hidden /><small>انتخاب مشاور پس از تأیید خرید و تکمیل پرونده فعال می‌شود.</small></div>
      )}
      <button type="button" className="primary" onClick={() => onAction(view.action)}>{view.actionLabel}</button>
      <a href="/about.html#direct-support">راهنمای پشتیبانی</a>
    </section>
  );
}
