import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AdminLayout } from "./components/AdminLayout";
import { api, type Me } from "./lib/api";
import { clearTokens, bootstrapAdminSession, isLoggedIn } from "./lib/auth";
import { AnnouncementsPage } from "./pages/AnnouncementsPage";
import { AuditPage } from "./pages/AuditPage";
import { BackupsPage } from "./pages/BackupsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DatabasePage } from "./pages/DatabasePage";
import { FeedbackPage } from "./pages/FeedbackPage";
import { LoginPage } from "./pages/LoginPage";
import { SqlPage } from "./pages/SqlPage";
import { PlansPage } from "./pages/PlansPage";
import { UsersPage } from "./pages/UsersPage";

function RequireAuth({
  me,
  children,
}: {
  me: Me | null;
  children: ReactNode;
}) {
  const location = useLocation();
  if (!isLoggedIn() || !me) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children;
}

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [booting, setBooting] = useState(true);
  const navigate = useNavigate();

  const refreshMe = useCallback(async () => {
    const ok = isLoggedIn() || (await bootstrapAdminSession());
    if (!ok) {
      setMe(null);
      setBooting(false);
      return;
    }
    try {
      const profile = await api<Me>("/auth/me");
      setMe(profile);
    } catch {
      clearTokens();
      setMe(null);
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  if (booting) {
    return (
      <div className="min-h-screen mesh-gradient flex items-center justify-center text-secondary">
        Загрузка…
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          me ? (
            <Navigate to="/" replace />
          ) : (
            <LoginPage
              onSuccess={async () => {
                await refreshMe();
                navigate("/", { replace: true });
              }}
            />
          )
        }
      />
      <Route
        element={
          <RequireAuth me={me}>
            <AdminLayout me={me!} onLogout={() => setMe(null)} />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="plans" element={<PlansPage />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="feedback" element={<FeedbackPage />} />
        <Route path="database" element={<DatabasePage />} />
        <Route path="sql" element={<SqlPage />} />
        <Route path="backups" element={<BackupsPage />} />
        <Route path="audit" element={<AuditPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
