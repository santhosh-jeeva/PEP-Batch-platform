import { useCallback, useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  ClipboardCheck,
  Trophy,
  GraduationCap,
  CheckCircle,
  Sparkles,
  AlertCircle,
  LogOut,
} from "lucide-react";
import {
  apiRequest,
  clearAuthSession,
  getAuthToken,
  getStoredUser,
  saveAuthSession,
  setUnauthorizedHandler,
} from "./api";
import AuthScreen from "./components/AuthScreen";
import DashboardView from "./components/DashboardView";
import StudentsView from "./components/StudentsView";
import EligibilityView from "./components/EligibilityView";
import RankingsView from "./components/RankingsView";
import AllocationsView from "./components/AllocationsView";
import ApprovalsView from "./components/ApprovalsView";
import AiInsightsView from "./components/AiInsightsView";
import StudentDetailModal from "./components/StudentDetailModal";
import Toast from "./components/Toast";
import "./App.css";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", breadcrumb: "Workspace / Overview", icon: LayoutDashboard },
  { id: "students", label: "Students", breadcrumb: "Workspace / Records", icon: Users },
  { id: "eligibility", label: "Eligibility", breadcrumb: "Pipeline / Rule Engine", icon: ClipboardCheck },
  { id: "rankings", label: "Rankings", breadcrumb: "Pipeline / Merit List", icon: Trophy },
  { id: "allocations", label: "Training Allocation", breadcrumb: "Pipeline / Batches", icon: GraduationCap },
  { id: "approvals", label: "Approvals", breadcrumb: "Governance / Review", icon: CheckCircle },
  { id: "ai-insights", label: "AI Insights", breadcrumb: "Intelligence / Analytics", icon: Sparkles },
];

function getInitials(name, email) {
  const source = (name || email || "A").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function App() {
  const [adminUser, setAdminUser] = useState(() => (getAuthToken() ? getStoredUser() : null));
  const [authChecking, setAuthChecking] = useState(() => Boolean(getAuthToken()));
  const [activeTab, setActiveTab] = useState("dashboard");
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = "success") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleForcedLogout = useCallback(() => {
    clearAuthSession();
    setAdminUser(null);
    setSummary(null);
    setSelectedStudentId(null);
    setActiveTab("dashboard");
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleForcedLogout);
    return () => setUnauthorizedHandler(null);
  }, [handleForcedLogout]);

  // Verify existing token on mount
  useEffect(() => {
    if (!getAuthToken()) return;
    let active = true;
    apiRequest("/api/auth/me")
      .then((res) => {
        if (!active) return;
        setAdminUser(res.user);
        saveAuthSession(getAuthToken(), res.user);
      })
      .catch(() => {
        if (!active) return;
        clearAuthSession();
        setAdminUser(null);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadSummary = useCallback(async () => {
    if (!getAuthToken()) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/dashboard/summary");
      setSummary(data);
    } catch (err) {
      if (err.status !== 401) {
        setError(
          "Cannot connect to backend. Check that your Node.js server is running on port 5000."
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!adminUser || authChecking) return;
    let active = true;
    apiRequest("/api/dashboard/summary")
      .then((data) => {
        if (!active) return;
        setSummary(data);
        setError("");
      })
      .catch((err) => {
        if (!active || err.status === 401) return;
        setError(
          "Cannot connect to backend. Check that your Node.js server is running on port 5000."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [adminUser, authChecking]);

  const handleAuthenticated = (token, user, isNewAccount) => {
    saveAuthSession(token, user);
    setAdminUser(user);
    setAuthChecking(false);
    setLoading(true);
    setError("");
    setActiveTab("dashboard");
    notify(
      isNewAccount
        ? `Account created! Welcome, ${user.full_name}.`
        : `Welcome back, ${user.full_name}.`
    );
  };

  const handleLogout = async () => {
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore logout request failures and clear local session anyway
    }
    handleForcedLogout();
    notify("You have been signed out.", "info");
  };

  if (authChecking) {
    return (
      <div className="auth-page">
        <div className="auth-loading">Checking administrator session...</div>
      </div>
    );
  }

  if (!adminUser) {
    return (
      <>
        <AuthScreen onAuthenticated={handleAuthenticated} />
        <Toast toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];
  const pendingCount = summary?.kpis?.allocations?.proposed || 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">P</div>
          <div>
            <h2>PEP-HOPE</h2>
            <p>Student Management</p>
          </div>
        </div>

        <p className="nav-heading">MAIN MENU</p>

        <nav aria-label="Primary navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav-item ${activeTab === id ? "active" : ""}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === "approvals" && pendingCount > 0 && (
                <span className="nav-badge">{pendingCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className={`status-dot ${error ? "offline" : ""}`} />
          {error ? "Backend Offline" : "Live API Connected"}
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="breadcrumb">{currentNav.breadcrumb}</p>
            <h1>{currentNav.label}</h1>
          </div>

          <div className="topbar-right">
            <div className="admin-profile">
              <div className="avatar">{getInitials(adminUser.full_name, adminUser.email)}</div>
              <div>
                <strong>{adminUser.full_name}</strong>
                <span>{adminUser.email}</span>
              </div>
            </div>
            <button type="button" className="refresh-button" onClick={handleLogout}>
              <LogOut size={15} /> Sign Out
            </button>
          </div>
        </header>

        {error && (
          <div className="error-message banner-mb">
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {activeTab === "dashboard" && (
          <DashboardView
            summary={summary}
            loading={loading}
            onRefresh={loadSummary}
            onNavigate={setActiveTab}
            onSelectStudent={setSelectedStudentId}
          />
        )}

        {activeTab === "students" && (
          <StudentsView onSelectStudent={setSelectedStudentId} onNotify={notify} />
        )}

        {activeTab === "eligibility" && (
          <EligibilityView
            onSelectStudent={setSelectedStudentId}
            onNotify={notify}
            onDataChange={loadSummary}
          />
        )}

        {activeTab === "rankings" && (
          <RankingsView
            onSelectStudent={setSelectedStudentId}
            onNotify={notify}
            onDataChange={loadSummary}
          />
        )}

        {activeTab === "allocations" && (
          <AllocationsView
            onSelectStudent={setSelectedStudentId}
            onNotify={notify}
            onDataChange={loadSummary}
          />
        )}

        {activeTab === "approvals" && (
          <ApprovalsView
            adminUser={adminUser}
            onSelectStudent={setSelectedStudentId}
            onNotify={notify}
            onDataChange={loadSummary}
          />
        )}

        {activeTab === "ai-insights" && (
          <AiInsightsView onSelectStudent={setSelectedStudentId} onNotify={notify} />
        )}

        <footer className="page-footer">
          PEP-HOPE · Selection, Ranking, Training Allocation &amp; AI Insights Platform
        </footer>
      </main>

      <StudentDetailModal
        studentId={selectedStudentId}
        onClose={() => setSelectedStudentId(null)}
      />

      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
