import { Icon } from "../ui/Icon";

export function CompanyPanelEmptyState() {
  return (
    <div className="flex shrink-0 flex-col gap-3">
      <div className="rounded-lg border border-blue-100/70 bg-gradient-to-b from-blue-50/40 via-white to-white p-4 shadow-sm">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon name="calendar_today" className="text-[18px]" />
        </div>
        <p className="mt-3 text-[13px] font-bold text-on-surface">
          Календарь компании
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-on-surface-variant opacity-70">
          Появится после создания компании или принятия приглашения. Здесь
          будут общие встречи и события команды.
        </p>
      </div>

      <div className="rounded-lg border border-blue-100/70 bg-white/80 p-4 shadow-sm">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon name="people" className="text-[18px]" />
        </div>
        <p className="mt-3 text-[13px] font-bold text-on-surface">Сотрудники</p>
        <p className="mt-1 text-[12px] leading-relaxed text-on-surface-variant opacity-70">
          Список участников и приглашения будут доступны, когда вы войдёте в
          корпоративное пространство.
        </p>
      </div>
    </div>
  );
}
