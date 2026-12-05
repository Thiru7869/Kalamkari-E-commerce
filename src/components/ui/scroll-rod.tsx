/** A wooden rod of a scroll, with a knob at each end. */
export function ScrollRod() {
  return (
    <span
      aria-hidden="true"
      className="relative z-10 -mx-3 block h-3 rounded-full bg-gradient-to-b from-wood-400 via-wood-600 to-wood-900 shadow-md"
    >
      <span className="absolute -left-1.5 -top-0.5 h-4 w-4 rounded-full bg-[radial-gradient(circle_at_35%_30%,#E9C77B,#7A5424_60%,#35200F)]" />
      <span className="absolute -right-1.5 -top-0.5 h-4 w-4 rounded-full bg-[radial-gradient(circle_at_35%_30%,#E9C77B,#7A5424_60%,#35200F)]" />
    </span>
  );
}
