import { Link } from "react-router-dom";
import { AuthShell } from "./AuthShell";

interface LegalPageProps {
  title: string;
  children: string;
}

function LegalPage({ title, children }: LegalPageProps) {
  return (
    <AuthShell brandTitle="ЛОГБУК">
      <Link
        to="/login"
        className="mb-5 inline-flex text-sm text-secondary underline underline-offset-2 hover:text-on-surface"
      >
        ← Назад ко входу
      </Link>
      <h2 className="mb-4 text-[1.6rem] font-bold tracking-tight text-on-surface">
        {title}
      </h2>
      <p className="text-sm leading-relaxed text-secondary whitespace-pre-line">
        {children}
      </p>
    </AuthShell>
  );
}

export function TermsPage() {
  return (
    <LegalPage title="Пользовательское соглашение">
      {`Используя сервис ЛОГБУК, вы подтверждаете, что ознакомлены с условиями использования платформы для хранения и обработки материалов встреч.

Сервис предоставляется «как есть». Вы обязуетесь не нарушать права третьих лиц и соблюдать применимое законодательство.

Полная редакция документа будет опубликована до коммерческого запуска.`}
    </LegalPage>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage title="Политика конфиденциальности">
      {`Мы обрабатываем персональные данные (email, имя, сведения об использовании сервиса) для предоставления доступа к ЛОГБУК, поддержки и улучшения продукта.

Данные хранятся на защищённых серверах. Мы не продаём персональные данные третьим лицам.

Вы можете запросить уточнение или удаление данных, обратившись в поддержку. Полная редакция политики будет опубликована до коммерческого запуска.`}
    </LegalPage>
  );
}
