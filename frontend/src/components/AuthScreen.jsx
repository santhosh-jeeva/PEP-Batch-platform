import { useState } from "react";
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  AlertCircle,
  ShieldCheck,
  GraduationCap,
} from "lucide-react";
import { apiRequest } from "../api";

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setErrorCode("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setErrorCode("");

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError("Please enter your email address and password.");
      return;
    }

    if (mode === "register") {
      if (fullName.trim().length < 2) {
        setError("Please enter your full name (at least 2 characters).");
        return;
      }
      if (password.length < 6) {
        setError("Password must be at least 6 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "register"
          ? { full_name: fullName.trim(), email: trimmedEmail, password }
          : { email: trimmedEmail, password };

      const data = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      onAuthenticated(data.token, data.user, mode === "register");
    } catch (err) {
      setError(err.message || "Authentication failed. Please try again.");
      setErrorCode(err.code || "");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-hero">
          <div className="auth-brand">
            <div className="brand-icon">P</div>
            <div>
              <h2>PEP-HOPE</h2>
              <p>Admin Portal</p>
            </div>
          </div>

          <div className="auth-hero-copy">
            <span className="auth-eyebrow">SECURE ACCESS</span>
            <h1>Student Selection, Ranking &amp; Training Allocation</h1>
            <p>
              Sign in with your administrator email to manage eligibility evaluation,
              merit rankings, batch allocations, approvals, and AI readiness insights.
            </p>
          </div>

          <ul className="auth-feature-list">
            <li>
              <ShieldCheck size={16} />
              <span>Protected API routes with signed session tokens</span>
            </li>
            <li>
              <GraduationCap size={16} />
              <span>Full audit trail tied to your administrator account</span>
            </li>
          </ul>
        </div>

        <div className="auth-form-pane">
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => switchMode("login")}
            >
              <LogIn size={15} /> Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => switchMode("register")}
            >
              <UserPlus size={15} /> Create Account
            </button>
          </div>

          <div className="auth-form-header">
            <h2>{mode === "login" ? "Welcome back" : "Create administrator account"}</h2>
            <p>
              {mode === "login"
                ? "Enter your registered email ID and password to continue."
                : "Register a new administrator profile to access the dashboard."}
            </p>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              <AlertCircle size={17} />
              <div>
                <span>{error}</span>
                {errorCode === "USER_NOT_FOUND" && (
                  <button
                    type="button"
                    className="auth-inline-action"
                    onClick={() => switchMode("register")}
                  >
                    Create account with this email →
                  </button>
                )}
                {errorCode === "EMAIL_EXISTS" && (
                  <button
                    type="button"
                    className="auth-inline-action"
                    onClick={() => switchMode("login")}
                  >
                    Sign in instead →
                  </button>
                )}
              </div>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === "register" && (
              <label className="auth-field">
                <span>Full Name</span>
                <div className="auth-input-wrap">
                  <User size={16} />
                  <input
                    type="text"
                    name="full_name"
                    autoComplete="name"
                    placeholder="e.g., Dr. Kavitha S"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
              </label>
            )}

            <label className="auth-field">
              <span>Email Address</span>
              <div className="auth-input-wrap">
                <Mail size={16} />
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="admin@college.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </label>

            <label className="auth-field">
              <span>Password</span>
              <div className="auth-input-wrap">
                <Lock size={16} />
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  placeholder={mode === "register" ? "Minimum 6 characters" : "Enter your password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={mode === "register" ? 6 : undefined}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            {mode === "register" && (
              <label className="auth-field">
                <span>Confirm Password</span>
                <div className="auth-input-wrap">
                  <Lock size={16} />
                  <input
                    type={showPassword ? "text" : "password"}
                    name="confirm_password"
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={6}
                    required
                  />
                </div>
              </label>
            )}

            <button type="submit" className="auth-submit" disabled={submitting}>
              {submitting ? (
                mode === "register" ? "Creating account..." : "Signing in..."
              ) : mode === "register" ? (
                <>
                  <UserPlus size={16} /> Create Administrator Account
                </>
              ) : (
                <>
                  <LogIn size={16} /> Sign In to Dashboard
                </>
              )}
            </button>
          </form>

          <p className="auth-switch-hint">
            {mode === "login" ? (
              <>
                New administrator?{" "}
                <button type="button" onClick={() => switchMode("register")}>
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already registered?{" "}
                <button type="button" onClick={() => switchMode("login")}>
                  Sign in here
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
