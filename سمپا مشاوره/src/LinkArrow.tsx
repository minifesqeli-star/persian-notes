export function LinkArrow({ direction }: { direction?: "down" | "up" }) {
  return <span className="sp-arrow" data-direction={direction} aria-hidden="true" />;
}
