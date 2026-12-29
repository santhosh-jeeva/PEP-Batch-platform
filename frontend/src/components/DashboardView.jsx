import {
  Users,
  ClipboardCheck,
  Trophy,
  GraduationCap,
  CheckCircle,
  RefreshCw,
  ArrowRight,
  Activity,
} from "lucide-react";
import { formatDateTime } from "../api";

export default function DashboardView({
  summary,
  loading,
  onRefresh,
  onNavigate,
  onSelectStudent,
}) {
  const kpis = summary?.kpis || {
    totalStudents: 0,
    eligibleStudents: 0,
    notEligibleStudents: 0,
    notEvaluatedStudents: 0,
    eligibilityRate: 0,
    rankedStudents: 0,
    allocations: { total: 0, proposed: 0, approved: 0, rejected: 0 },
    totalCapacity: 0,
    totalSeatsUsed: 0,
    remainingSeats: 0,
    avgCgpa: 0,
    avgCoding: 0,
  };

  const pipelineSteps = [
    {
      step: 1,
      title: "Evaluate Eligibility",
      status: kpis.eligibleStudents + kpis.notEligibleStudents > 0 ? "Completed" : "Pending",
      meta: `${kpis.eligibleStudents} eligible of ${kpis.totalStudents}`,
      tab: "eligibility",
    },
    {
      step: 2,
      title: "Generate Rankings",
      status: kpis.rankedStudents > 0 ? "Completed" : "Pending",
      meta: `${kpis.rankedStudents} ranked students`,
      tab: "rankings",
    },
    {
      step: 3,
      title: "Allocate Batches",
      status: kpis.allocations.total > 0 ? "Completed" : "Pending",
      meta: `${kpis.allocations.total} allocations created`,
      tab: "allocations",
    },
    {
      step: 4,
      title: "Admin Approvals",
      status:
        kpis.allocations.proposed > 0
          ? "In Review"
          : kpis.allocations.approved > 0
          ? "Completed"
          : "Pending",
      meta: `${kpis.allocations.approved} approved · ${kpis.allocations.proposed} pending`,
      tab: "approvals",
    },
  ];

  const maxDeptCount = Math.max(1, ...(summary?.departments || []).map((d) => d.count));

  return (
    <div className="view-stack">
      <section className="welcome">
        <div>
          <p className="eyebrow">STUDENT DEVELOPMENT PLATFORM</p>
          <h2>Welcome to PEP-HOPE</h2>
          <p>
            Manage student eligibility evaluation, merit rankings, capacity-aware
            training allocations, administrator approvals, and AI domain-fit insights
            from one unified portal.
          </p>
        </div>
        <div className="welcome-icon">
          <GraduationCap size={56} strokeWidth={1.4} />
        </div>
      </section>

      <div className="section-heading">
        <div>
          <h2>Platform Overview</h2>
          <p>Live summary synced with your backend and Supabase</p>
        </div>
        <button className="refresh-button" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={15} className={loading ? "spin" : ""} /> Refresh
        </button>
      </div>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon purple">
            <Users size={22} />
          </div>
          <p>Total Students</p>
          <h3>{loading ? "..." : kpis.totalStudents}</h3>
          <span>Avg CGPA {kpis.avgCgpa} · Avg Coding {kpis.avgCoding}</span>
        </div>

        <div className="stat-card">
          <div className="stat-icon green">
            <ClipboardCheck size={22} />
          </div>
          <p>Eligible Students</p>
          <h3>{loading ? "..." : kpis.eligibleStudents}</h3>
          <span>
            {kpis.eligibilityRate}% pass rate · {kpis.notEligibleStudents} ineligible
          </span>
        </div>

        <div className="stat-card">
          <div className="stat-icon orange">
            <Trophy size={22} />
          </div>
          <p>Ranked Students</p>
          <h3>{loading ? "..." : kpis.rankedStudents}</h3>
          <span>Merit-ordered cohort</span>
        </div>

        <div className="stat-card">
          <div className="stat-icon blue">
            <CheckCircle size={22} />
          </div>
          <p>Allocations</p>
          <h3>{loading ? "..." : kpis.allocations.total}</h3>
          <span>
            {kpis.allocations.approved} approved · {kpis.allocations.proposed} proposed
          </span>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-header">
          <div>
            <h2>Selection &amp; Allocation Workflow</h2>
            <p>Track each stage from raw records to approved training batches</p>
          </div>
        </div>
        <div className="pipeline-grid">
          {pipelineSteps.map((s) => (
            <button
              key={s.step}
              type="button"
              className="pipeline-step"
              onClick={() => onNavigate(s.tab)}
            >
              <div className="pipeline-step-top">
                <span className="step-num">{s.step}</span>
                <span
                  className={`pill ${
                    s.status === "Completed"
                      ? "pill-green"
                      : s.status === "In Review"
                      ? "pill-orange"
                      : "pill-gray"
                  }`}
                >
                  {s.status}
                </span>
              </div>
              <strong>{s.title}</strong>
              <span className="pipeline-meta">{s.meta}</span>
              <span className="pipeline-link">
                Open module <ArrowRight size={13} />
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="two-col-grid">
        <section className="panel-card">
          <div className="panel-header">
            <div>
              <h2>Program Demand vs Capacity</h2>
              <p>
                {kpis.totalSeatsUsed} / {kpis.totalCapacity} seats utilized ({kpis.remainingSeats}{" "}
                remaining)
              </p>
            </div>
            <button className="text-link" onClick={() => onNavigate("allocations")}>
              Manage Batches
            </button>
          </div>
          <div className="metric-bars">
            {(summary?.programs || []).map((p) => {
              const pct = p.capacity > 0 ? Math.min(100, Math.round((p.allocated / p.capacity) * 100)) : 0;
              return (
                <div key={p.program_id} className="metric-bar-row">
                  <div className="metric-bar-label">
                    <strong>{p.program_name}</strong>
                    <span>
                      {p.allocated}/{p.capacity} seats · {p.first_choice_demand} 1st-choice
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${pct}%`,
                        background: pct >= 95 ? "#e05b5b" : pct >= 70 ? "#e8953c" : "#7164ec",
                      }}
                    />
                  </div>
                </div>
              );
            })}
            {(!summary?.programs || summary.programs.length === 0) && (
              <p className="table-message">No program data loaded yet.</p>
            )}
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-header">
            <div>
              <h2>Department Distribution</h2>
              <p>Students enrolled per academic department</p>
            </div>
            <button className="text-link" onClick={() => onNavigate("students")}>
              View Students
            </button>
          </div>
          <div className="metric-bars">
            {(summary?.departments || []).map((d) => (
              <div key={d.department} className="metric-bar-row">
                <div className="metric-bar-label">
                  <strong>{d.department}</strong>
                  <span>{d.count} students</span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.round((d.count / maxDeptCount) * 100)}%`,
                      background: "#448ce5",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="two-col-grid">
        <section className="table-card no-margin">
          <div className="table-heading">
            <div>
              <h2>Top Ranked Students</h2>
              <p>Highest merit scores in the cohort</p>
            </div>
            <button className="text-link" onClick={() => onNavigate("rankings")}>
              Full Leaderboard
            </button>
          </div>
          {summary?.topRanked?.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Student</th>
                    <th>Dept</th>
                    <th>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.topRanked.map((r) => (
                    <tr
                      key={r.student_id}
                      className="clickable-row"
                      onClick={() => onSelectStudent(r.student_id)}
                    >
                      <td>
                        <span className="pill pill-purple">#{r.rank_position}</span>
                      </td>
                      <td>
                        <strong className="cell-primary">{r.name}</strong>
                        <span className="cell-sub">{r.student_id}</span>
                      </td>
                      <td>{r.department}</td>
                      <td>
                        <span className="cgpa-pill">{r.total_score}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="table-message">
              No rankings generated yet. Run Eligibility and Rankings to populate.
            </p>
          )}
        </section>

        <section className="panel-card">
          <div className="panel-header">
            <div>
              <h2>Recent Audit Activity</h2>
              <p>Latest administrative and pipeline actions</p>
            </div>
            <button className="text-link" onClick={() => onNavigate("approvals")}>
              View All
            </button>
          </div>
          {summary?.recentLogs?.length ? (
            <ul className="audit-feed">
              {summary.recentLogs.map((log, idx) => (
                <li key={log.log_id || idx} className="audit-feed-item">
                  <div className="audit-dot">
                    <Activity size={13} />
                  </div>
                  <div className="audit-content">
                    <strong>{log.action_type || log.action || "ACTION"}</strong>
                    <span>
                      {log.performed_by || log.user_id || "Admin"} · {log.entity_type} #{log.entity_id}
                    </span>
                  </div>
                  <time>{formatDateTime(log.created_at)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="table-message">
              No audit logs recorded yet. Actions like evaluating eligibility or approving
              allocations will appear here.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
