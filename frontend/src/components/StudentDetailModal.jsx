import { useEffect, useRef, useState } from "react";
import {
  X,
  Sparkles,
  Award,
  CheckCircle2,
  XCircle,
  BookOpen,
  Briefcase,
  FolderGit2,
  AlertTriangle,
} from "lucide-react";
import { apiRequest } from "../api";

export default function StudentDetailModal({ studentId, onClose }) {
  const dialogRef = useRef(null);
  const [state, setState] = useState({ id: null, data: null, error: "" });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!studentId) {
      if (dialog.open) dialog.close();
      return;
    }

    if (!dialog.open) dialog.showModal();
    let active = true;
    apiRequest(`/api/students/${encodeURIComponent(studentId)}`)
      .then((res) => {
        if (active) setState({ id: studentId, data: res, error: "" });
      })
      .catch((err) => {
        if (active) {
          setState({
            id: studentId,
            data: null,
            error: err.message || "Could not load student profile",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [studentId]);

  const loading = Boolean(studentId) && state.id !== studentId;
  const data = state.id === studentId ? state.data : null;
  const error = state.id === studentId ? state.error : "";

  const handleBackdropClick = (e) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const s = data?.student;
  const a = data?.assessment;
  const elig = data?.eligibility;
  const rank = data?.ranking;
  const alloc = data?.allocation;
  const ai = data?.aiRecommendation;

  const isIntern =
    s?.internship_experience === true ||
    ["yes", "true", "1", "y"].includes(String(s?.internship_experience || "").toLowerCase());

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog modal-lg"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      aria-labelledby="student-modal-title"
    >
      <div className="modal-inner">
        <div className="modal-header">
          <div>
            <p className="modal-eyebrow">STUDENT PROFILE &amp; AI FIT ANALYSIS</p>
            <h2 id="student-modal-title">
              {s ? `${s.name} (${s.student_id})` : studentId || "Student Details"}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close student modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {loading && <p className="table-message">Loading student profile and AI analysis...</p>}
          {error && <div className="error-message">{error}</div>}

          {!loading && !error && s && (
            <div className="detail-layout">
              <div className="detail-summary-row">
                <div className="detail-chip">
                  <BookOpen size={15} />
                  <span>{s.department} · Year {s.year}</span>
                </div>
                <div className="detail-chip">
                  <Award size={15} />
                  <span>CGPA {s.cgpa}</span>
                </div>
                <div className="detail-chip">
                  <FolderGit2 size={15} />
                  <span>{s.projects_count ?? 0} Projects</span>
                </div>
                <div className="detail-chip">
                  <Briefcase size={15} />
                  <span>{isIntern ? "Internship: Yes" : "Internship: No"}</span>
                </div>
              </div>

              <div className="detail-grid">
                <div className="sub-card">
                  <h3>Academic &amp; Assessment Scores</h3>
                  <div className="metric-bars">
                    {[
                      { label: "Coding Score", value: a?.coding_score ?? 0, color: "#7164ec" },
                      { label: "DSA Score", value: a?.dsa_score ?? 0, color: "#448ce5" },
                      { label: "Aptitude Score", value: a?.aptitude_score ?? 0, color: "#e8953c" },
                      { label: "Communication", value: s.communication_score ?? 0, color: "#1caa72" },
                      { label: "Attendance", value: s.attendance ?? 0, color: "#0f766e" },
                    ].map((m) => (
                      <div key={m.label} className="metric-bar-row">
                        <div className="metric-bar-label">
                          <span>{m.label}</span>
                          <strong>{m.value}/100</strong>
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{ width: `${Math.min(100, Math.max(0, Number(m.value)))}%`, background: m.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="sub-card">
                  <h3>Selection Pipeline Status</h3>
                  <div className="status-list">
                    <div className="status-row">
                      <span>Eligibility</span>
                      {elig ? (
                        <span className={`pill ${elig.is_eligible ? "pill-green" : "pill-red"}`}>
                          {elig.is_eligible ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                          {elig.is_eligible ? "Eligible" : "Not Eligible"}
                        </span>
                      ) : (
                        <span className="pill pill-gray">Not Evaluated</span>
                      )}
                    </div>
                    {elig && (
                      <p className="status-note">
                        Avg Score: <strong>{elig.eligibility_score ?? "N/A"}</strong> · {elig.reason}
                      </p>
                    )}

                    <div className="status-row">
                      <span>Merit Ranking</span>
                      {rank ? (
                        <span className="pill pill-purple">
                          Rank #{rank.rank_position} · Score {rank.total_score}
                        </span>
                      ) : (
                        <span className="pill pill-gray">Not Ranked</span>
                      )}
                    </div>

                    <div className="status-row">
                      <span>Preferred Track</span>
                      <strong>
                        {data.preferences?.length
                          ? data.preferences.map((p) => p.program_name).join(", ")
                          : "None recorded"}
                      </strong>
                    </div>

                    <div className="status-row">
                      <span>Training Allocation</span>
                      {alloc ? (
                        <span
                          className={`pill ${
                            alloc.allocation_status === "approved"
                              ? "pill-green"
                              : alloc.allocation_status === "rejected"
                              ? "pill-red"
                              : "pill-orange"
                          }`}
                        >
                          {alloc.allocation_status.toUpperCase()}
                        </span>
                      ) : (
                        <span className="pill pill-gray">Unallocated</span>
                      )}
                    </div>
                    {alloc && (
                      <p className="status-note">
                        {alloc.programs?.program_name || alloc.program_id} ·{" "}
                        {alloc.batches?.batch_name || alloc.batch_id}
                      </p>
                    )}
                    {data.approval && (
                      <p className="status-note">
                        Reviewed by <strong>{data.approval.reviewed_by}</strong>
                        {data.approval.remarks ? ` — "${data.approval.remarks}"` : ""}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {ai && (
                <div className="sub-card ai-card">
                  <div className="ai-card-header">
                    <div className="ai-title">
                      <Sparkles size={17} />
                      <h3>AI Domain-Fit Recommendation</h3>
                    </div>
                    <div className="ai-badges">
                      <span className="pill pill-purple">
                        Readiness: {ai.readiness_score}/100
                      </span>
                      <span className="pill pill-blue">{ai.readiness_tier}</span>
                      <span
                        className={`pill ${
                          ai.preference_alignment === "Strong Match"
                            ? "pill-green"
                            : ai.preference_alignment === "Good Match"
                            ? "pill-blue"
                            : "pill-orange"
                        }`}
                      >
                        {ai.preference_alignment}
                      </span>
                    </div>
                  </div>

                  <div className="ai-programs-grid">
                    {ai.recommended_programs?.map((prog, idx) => (
                      <div
                        key={prog.program_id}
                        className={`ai-program-item ${idx === 0 ? "top-fit" : ""}`}
                      >
                        <div className="ai-program-top">
                          <strong>
                            {idx === 0 ? "★ " : ""}
                            {prog.program_name}
                            {prog.matches_preference ? " (Preferred)" : ""}
                          </strong>
                          <span>{prog.fit_score}% fit</span>
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{
                              width: `${Math.min(100, prog.fit_score)}%`,
                              background: idx === 0 ? "#7164ec" : "#9ea4bf",
                            }}
                          />
                        </div>
                        <p>{prog.rationale}</p>
                      </div>
                    ))}
                  </div>

                  <div className="ai-split">
                    <div>
                      <h4>Key Strengths</h4>
                      <div className="tag-list">
                        {ai.strengths?.map((st) => (
                          <span key={st} className="pill pill-green">
                            {st}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div>
                      <h4>Skill Gaps &amp; Coaching</h4>
                      {ai.skill_gaps?.length ? (
                        <ul className="gap-list">
                          {ai.skill_gaps.map((g) => (
                            <li key={g.area}>
                              <AlertTriangle size={13} />
                              <span>
                                <strong>{g.area}</strong> ({g.current} / target {g.target}):{" "}
                                {g.recommendation}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="status-note">No critical skill gaps detected!</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
