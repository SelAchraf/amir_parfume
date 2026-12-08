/** Red star after the label of a field that cannot stay empty. Put `aria-required` (or `required`) on the field itself. */
export function RequiredMark() {
  return <span className="text-danger" aria-hidden>{" *"}</span>;
}
