export default function Loading() {
  return (
    <div className="min-h-[60vh] w-full flex flex-col items-center justify-center gap-3">
      <progress aria-label="Memuat halaman" className="loading-spinner" />
      <span className="text-xs font-semibold text-slate-500">
        Memuat halaman...
      </span>
    </div>
  );
}
