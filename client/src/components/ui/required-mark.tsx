/** Red star after the label of a field that cannot stay empty. Put `aria-required` (or `required`) on the field itself. */
export function RequiredMark() {
  return <span className="text-danger" aria-hidden>{" *"}</span>;
}

/** The key to the star, in words, once per form (WCAG 3.3.2, a11y audit A9). */
export function RequiredNote({ children, className = "" }: { children: string; className?: string }) {
  const [before, after = ""] = children.split("*");
  return (
    <p className={className}>
      {before}
      <span className="text-danger">*</span>
      {after}
    </p>
  );
}
