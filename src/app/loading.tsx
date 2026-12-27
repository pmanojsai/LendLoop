export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="h-7 w-40 animate-pulse rounded bg-stone-200" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-xl border border-line bg-surface"
          />
        ))}
      </div>
    </div>
  );
}
