interface PromoCardProps {
  badge: string;
  title: string;
  imageUrl: string;
}

export function PromoCard({ badge, title, imageUrl }: PromoCardProps) {
  return (
    <button
      type="button"
      className="group relative aspect-[16/9] w-full max-h-[180px] cursor-pointer overflow-hidden rounded-xl bg-primary text-left shadow-lg"
    >
      <div
        className="absolute inset-0 z-0 bg-cover bg-center opacity-40 transition-opacity group-hover:opacity-60"
        style={{ backgroundImage: `url('${imageUrl}')` }}
      />
      <div className="absolute inset-0 z-10 flex flex-col justify-end bg-gradient-to-t from-black via-transparent to-transparent p-4">
        <span className="mb-1 text-[8px] font-bold uppercase tracking-widest text-white/60">
          {badge}
        </span>
        <p className="text-[13px] font-bold leading-tight text-white">{title}</p>
      </div>
    </button>
  );
}
