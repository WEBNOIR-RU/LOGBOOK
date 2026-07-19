interface PromoCardProps {
  badge: string;
  title: string;
  imageUrl: string;
}

export function PromoCard({ badge, title, imageUrl }: PromoCardProps) {
  return (
    <button
      type="button"
      className="group relative bg-primary rounded-xl overflow-hidden aspect-[4/3] cursor-pointer shadow-lg w-full text-left"
    >
      <div
        className="absolute inset-0 z-0 opacity-40 group-hover:opacity-60 transition-opacity bg-cover bg-center"
        style={{ backgroundImage: `url('${imageUrl}')` }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent p-4 flex flex-col justify-end z-10">
        <span className="text-[8px] font-bold text-white/60 uppercase tracking-widest mb-1">
          {badge}
        </span>
        <p className="text-white font-bold text-[13px] leading-tight">{title}</p>
      </div>
    </button>
  );
}
