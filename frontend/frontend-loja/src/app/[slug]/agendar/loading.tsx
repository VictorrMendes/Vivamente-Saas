export default function AgendarLoading() {
  return (
    <div className="mesa" aria-hidden="true">
      <div className="landing-container py-14">
        <div className="papel mx-auto flex max-w-2xl animate-pulse flex-col gap-5 p-8 motion-reduce:animate-none">
          <div className="h-10 w-1/2 rounded-md bg-surface-sunken" />
          <div className="h-4 w-full rounded-sm bg-surface-sunken" />
          <div className="h-12 w-full rounded-md bg-surface-sunken" />
          <div className="h-40 w-full rounded-md bg-surface-sunken" />
          <div className="h-12 w-full rounded-md bg-surface-sunken" />
        </div>
      </div>
    </div>
  );
}
