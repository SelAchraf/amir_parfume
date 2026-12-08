/** Placeholders while the browser reads the cart or the favourites: same boxes as the final content, so nothing jumps. */
export function CardSkeletons({ count = 4 }: { count?: number }) {
  return (
    <div aria-hidden className="mt-10 grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="grid gap-3">
          <div className="stage aspect-4/5" />
          <div className="bg-poudre h-3 w-1/3" />
          <div className="bg-poudre h-5 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export function LineSkeleton({ tile = "size-20" }: { tile?: string }) {
  return (
    <div aria-hidden className="flex gap-4 py-4">
      <div className={`stage shrink-0 rounded-xs ${tile}`} />
      <div className="grid flex-1 content-start gap-2">
        <div className="bg-poudre h-3 w-1/4" />
        <div className="bg-poudre h-5 w-2/3" />
      </div>
    </div>
  );
}
