import { Link } from "react-router-dom";
import { useDocumentSeo } from "../../hooks/useDocumentSeo";
import { AuthShell } from "./AuthShell";

interface LegalPageProps {
  title: string;
  children: string;
  seoTitle: string;
  seoDescription: string;
  path: string;
}

function LegalPage({
  title,
  children,
  seoTitle,
  seoDescription,
  path,
}: LegalPageProps) {
  useDocumentSeo({
    title: seoTitle,
    description: seoDescription,
    path,
    robots: "index, follow",
  });

  return (
    <AuthShell brandTitle="ЛОГБУК">
      <Link
        to="/login"
        className="mb-5 inline-flex text-sm text-secondary underline underline-offset-2 hover:text-on-surface"
      >
        ← Назад ко входу
      </Link>
      <h1 className="mb-4 text-[1.6rem] font-bold tracking-tight text-on-surface">
        {title}
      </h1>
      <p className="text-sm leading-relaxed text-secondary whitespace-pre-line">
        {children}
      </p>
    </AuthShell>
  );
}

export function TermsPage() {
  return (
    <LegalPage
      title="Пользовательское соглашение"
      seoTitle="Пользовательское соглашение | ЛОГБУК"
      seoDescription="Условия использования ЛОГБУК — автоматической базы знаний встреч."
      path="/legal/terms"
    >
      {`Используя сервис ЛОГБУК, вы подтверждаете, что ознакомлены с условиями использования платформы для хранения и обработки материалов встреч.

Сервис предоставляется «как есть». Вы обязуетесь не нарушать права третьих лиц и соблюдать применимое законодательство.

Полная редакция документа будет опубликована до коммерческого запуска.`}
    </LegalPage>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage
      title="Политика конфиденциальности"
      seoTitle="Политика конфиденциальности | ЛОГБУК"
      seoDescription="Как ЛОГБУК обрабатывает персональные данные в базе знаний встреч."
      path="/legal/privacy"
    >
      {`Мы обрабатываем персональные данные (email, имя, сведения об использовании сервиса) для предоставления доступа к ЛОГБУК, поддержки и улучшения продукта.

Данные хранятся на защищённых серверах. Мы не продаём персональные данные третьим лицам.

Вы можете запросить уточнение или удаление данных, обратившись в поддержку. Полная редакция политики будет опубликована до коммерческого запуска.`}
    </LegalPage>
  );
}
