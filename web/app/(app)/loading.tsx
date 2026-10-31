export default function Loading() {
  return (
    <div className="flex h-full flex-col bg-surface" aria-busy="true" aria-label="Yükleniyor">
      <div className="flex h-12 items-center gap-2 border-b border-line px-4">
        <div className="skeleton h-8 w-56" />
        <div className="skeleton h-8 w-36" />
      </div>
      {Array.from({ length: 14 }, (_, index) => (
        <div key={index} className="flex h-[34px] items-center gap-6 border-b border-line/60 px-4">
          <div className="skeleton h-3.5 w-16" />
          <div className="skeleton h-3.5 w-48" />
          <div className="skeleton ml-auto h-3.5 w-20" />
          <div className="skeleton h-3.5 w-20" />
        </div>
      ))}
    </div>
  );
}
