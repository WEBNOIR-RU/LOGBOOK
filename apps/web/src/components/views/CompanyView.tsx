import type { CompanyFolder, CompanyRole } from "../../types";
import { Icon } from "../ui/Icon";

const ROLE_LABELS: Record<CompanyRole, string> = {
  admin: "Админ",
  member: "Участник",
  viewer: "Наблюдатель",
};

interface CompanyViewProps {
  companyName: string;
  memberCount: number;
  folders: CompanyFolder[];
  pendingInvites?: number;
}

function CompanyFolderCard({ folder }: { folder: CompanyFolder }) {
  return (
    <div className="group relative aspect-square w-full rounded-xl">
      <div className="company-folder-shell absolute inset-0 overflow-hidden rounded-xl border-2 border-white/20">
        {folder.coverUrl ? (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-40"
            style={{ backgroundImage: `url('${folder.coverUrl}')` }}
            aria-hidden="true"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/55 to-black/90" />

        <div className="absolute left-2.5 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white backdrop-blur-[2px]">
          <Icon name="domain" className="text-[15px]" />
        </div>

        <div className="absolute inset-x-0 bottom-0 z-10 space-y-1 p-3">
          <p className="text-[12px] font-bold leading-tight text-white drop-shadow-sm min-[1920px]:text-[13px]">
            {folder.title}
          </p>
          <p className="text-[9px] text-white/55">
            {folder.teamLabel ?? "Команда"} · {ROLE_LABELS[folder.role]}
          </p>
          <div className="flex items-baseline gap-1 pt-0.5">
            <span className="text-lg font-bold leading-none text-white">
              {folder.fileCount}
            </span>
            <span className="text-[8px] text-white/50">файлов</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CompanyView({
  companyName,
  memberCount,
  folders,
  pendingInvites = 1,
}: CompanyViewProps) {
  return (
    <div className="relative flex h-full min-h-0 w-[72%] flex-col overflow-hidden border-r border-border-muted pt-[5px] pr-[5px] pb-4 pl-4 min-[1800px]:w-[68%]">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-on-surface-variant opacity-50">
            Компания
          </p>
          <h2 className="mt-1 text-[18px] font-bold text-on-surface min-[1920px]:text-[20px]">
            {companyName}
          </h2>
          <p className="mt-1 text-[12px] text-on-surface-variant opacity-60">
            Корпоративные папки — отдельно от личной рабочей области
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-border-muted bg-white/70 px-3 py-1.5 text-[10px] font-bold">
            <Icon name="people" className="text-[13px]" />
            {memberCount} сотрудников
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-border-muted bg-white/70 px-3 py-1.5 text-[10px] font-bold">
            <Icon name="person_add" className="text-[13px]" />
            {pendingInvites} приглашение
          </div>
        </div>
      </div>

      <div
        data-workspace-scroll
        className="min-h-0 flex-1 overflow-y-auto pr-1"
      >
        <section className="space-y-2.5 pb-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[13px] font-bold text-on-surface">Папки компании</h3>
            <span className="text-[11px] text-on-surface-variant opacity-50">
              {folders.length}
            </span>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(116px,140px))] content-start gap-3 min-[1920px]:grid-cols-[repeat(auto-fill,minmax(140px,168px))] min-[1920px]:gap-4">
            {folders.map((folder) => (
              <CompanyFolderCard key={folder.id} folder={folder} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
