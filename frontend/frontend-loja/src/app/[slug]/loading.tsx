export default function ProfessionalLoading() {
  return (
    <div className="mesa min-h-screen" aria-hidden="true">
      <div className="landing-container flex animate-pulse flex-col items-center gap-6 pt-12 motion-reduce:animate-none sm:flex-row sm:items-end">
        <div className="aspect-[4/5] w-48 rounded-t-pill bg-white/10 sm:w-60" />
        <div className="flex w-full max-w-md flex-col gap-3 pb-12">
          <div className="h-10 w-2/3 rounded-md bg-white/10" />
          <div className="h-4 w-1/3 rounded-sm bg-white/10" />
          <div className="h-12 w-48 rounded-md bg-white/10" />
        </div>
      </div>
    </div>
  );
}
