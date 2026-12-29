import { useCallback, useEffect, useState } from "react";
import { Sparkles, RefreshCw, Lightbulb, AlertTriangle, TrendingUp } from "lucide-react";
import { apiRequest } from "../api";

export default function AiInsightsView({ onSelectStudent, onNotify }) {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadInsights = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest("/api/ai/insights");
      setInsights(data);
    } catch (err) {
      onNotify(err.message || "Could not load AI insights", "error");
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    let active = true;
    apiRequest("/api/ai/insights")
      .then((data) => {
        if (active) setInsights(data);
      })
      .catch((err) => {
        if (active) onNotify(err.message || "Could not load AI insights", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotify]);

  if (loading && !insights) {
    return (
      <div className="panel-card">
        <p className="table-message">Running AI cohort analytics &amp; recommendation engine...</p>
      </div>
    );
  }

  const cs = insights?.cohort_summary || {};
  const bn = insights?.eligibility_bottlenecks || {};
  const skills = insights?.skill_averages || {};
  const tiers = cs.tier_distribution || {};
  const total = cs.total_students || 1;

  return (
    <div className="view-stack">
      <div className="section-heading no-top">
        <div className="inline-title">
          <Sparkles size={20} color="#7164ec" />
          <div>
            <h2>AI Readiness &amp; Domain-Fit Insights</h2>
            <p>
              Cohort intelligence, skill-gap bottlenecks, and training track fit recommendations
            </p>
          </div>
        </div>
        <div className="button-row">
          <span
            className={`pill ${
              insights?.engine === "python-ai-service" ? "pill-green" : "pill-blue"
            }`}
          >
            Engine:{" "}
            {insights?.engine === "python-ai-service"
              ? "Python Flask AI Service"
              : "Built-in Scoring Engine"}
          </span>
          <button className="refresh-button" onClick={loadInsights} disabled={loading}>
            <RefreshCw size={15} className={loading ? "spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      <section className="stats-grid">
        <div className="stat-card compact">
          <p>Avg Readiness Score</p>
          <h3 className="text-purple">{cs.average_readiness ?? 0}/100</h3>
          <span>Across {cs.total_students ?? 0} students</span>
        </div>
        <div className="stat-card compact">
          <p>Preference–Fit Match</p>
          <h3 className="text-green">{cs.preference_match_rate ?? 0}%</h3>
          <span>Top-2 AI recommended match</span>
        </div>
        <div className="stat-card compact">
          <p>Placement Ready</p>
          <h3>{tiers["Placement Ready"] ?? 0}</h3>
          <span>Readiness score ≥ 80</span>
        </div>
        <div className="stat-card compact">
          <p>Need Upskilling</p>
          <h3 className="text-orange">
            {(tiers["Needs Upskilling"] ?? 0) + (tiers["Foundation Needed"] ?? 0)}
          </h3>
          <span>Readiness score &lt; 68</span>
        </div>
      </section>

      {insights?.top_recommendations?.length > 0 && (
        <section className="panel-card ai-card">
          <div className="panel-header">
            <div className="ai-title">
              <Lightbulb size={18} />
              <h2>Actionable Cohort Recommendations</h2>
            </div>
          </div>
          <ul className="recommendation-list">
            {insights.top_recommendations.map((rec, i) => (
              <li key={i}>
                <TrendingUp size={15} />
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="two-col-grid">
        <section className="panel-card">
          <div className="panel-header">
            <div>
              <h2>Cohort Skill Averages</h2>
              <p>Normalized 0–100 benchmark across technical &amp; soft skills</p>
            </div>
          </div>
          <div className="metric-bars">
            {[
              { label: "Coding Proficiency", val: skills.coding ?? 0, color: "#7164ec" },
              { label: "DSA & Problem Solving", val: skills.dsa ?? 0, color: "#448ce5" },
              { label: "Aptitude", val: skills.aptitude ?? 0, color: "#e8953c" },
              { label: "Communication", val: skills.communication ?? 0, color: "#1caa72" },
              { label: "Attendance", val: skills.attendance ?? 0, color: "#0f766e" },
              { label: "CGPA (scaled ×10)", val: skills.cgpa_scaled ?? 0, color: "#6366f1" },
            ].map((item) => (
              <div key={item.label} className="metric-bar-row">
                <div className="metric-bar-label">
                  <strong>{item.label}</strong>
                  <span>{item.val}/100</span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.min(100, item.val)}%`, background: item.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-header">
            <div>
              <h2>Readiness Tier &amp; Eligibility Bottlenecks</h2>
              <p>Distribution of readiness tiers and criteria blocking eligibility</p>
            </div>
          </div>
          <div className="metric-bars">
            {[
              { label: "Placement Ready (≥80)", count: tiers["Placement Ready"] ?? 0, color: "#1caa72" },
              { label: "High Potential (68–79)", count: tiers["High Potential"] ?? 0, color: "#448ce5" },
              { label: "Needs Upskilling (55–67)", count: tiers["Needs Upskilling"] ?? 0, color: "#e8953c" },
              { label: "Foundation Needed (<55)", count: tiers["Foundation Needed"] ?? 0, color: "#e05b5b" },
            ].map((t) => (
              <div key={t.label} className="metric-bar-row">
                <div className="metric-bar-label">
                  <span>{t.label}</span>
                  <strong>
                    {t.count} ({((t.count / total) * 100).toFixed(1)}%)
                  </strong>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${(t.count / total) * 100}%`, background: t.color }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="bottleneck-strip">
            <div className="bottleneck-chip">
              <AlertTriangle size={14} />
              <span>CGPA &lt; {bn.thresholds?.min_cgpa ?? 7.0}: <strong>{bn.fail_cgpa ?? 0}</strong></span>
            </div>
            <div className="bottleneck-chip">
              <AlertTriangle size={14} />
              <span>Attendance &lt; {bn.thresholds?.min_attendance ?? 75}%: <strong>{bn.fail_attendance ?? 0}</strong></span>
            </div>
            <div className="bottleneck-chip">
              <AlertTriangle size={14} />
              <span>Avg Score &lt; {bn.thresholds?.min_avg_score ?? 50}: <strong>{bn.fail_avg_score ?? 0}</strong></span>
            </div>
          </div>
        </section>
      </div>

      <section className="table-card no-margin">
        <div className="table-heading">
          <div>
            <h2>Domain Demand vs AI Recommended Fit vs Capacity</h2>
            <p>Spot oversubscribed tracks and students better matched to alternative programs</p>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Program</th>
                <th>1st-Choice Demand</th>
                <th>AI Best-Fit Count</th>
                <th>Batch Capacity</th>
                <th>Allocated</th>
                <th>Seat Gap</th>
              </tr>
            </thead>
            <tbody>
              {(insights?.domain_demand || []).map((d) => (
                <tr key={d.program_id}>
                  <td>
                    <strong className="cell-primary">{d.program_name}</strong>
                  </td>
                  <td>{d.preferred_count}</td>
                  <td>
                    <span className="pill pill-purple">{d.ai_recommended_count}</span>
                  </td>
                  <td>{d.capacity}</td>
                  <td>{d.allocated}</td>
                  <td>
                    {d.seat_gap > 0 ? (
                      <span className="pill pill-red">+{d.seat_gap} over</span>
                    ) : (
                      <span className="pill pill-green">Balanced</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="table-card no-margin">
        <div className="table-heading">
          <div>
            <h2>Department Readiness Leaderboard</h2>
            <p>Average performance metrics grouped by academic department</p>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Department</th>
                <th>Students</th>
                <th>Eligible Rate</th>
                <th>Avg CGPA</th>
                <th>Coding</th>
                <th>DSA</th>
                <th>Aptitude</th>
                <th>Comm.</th>
                <th>Readiness</th>
              </tr>
            </thead>
            <tbody>
              {(insights?.department_analytics || []).map((d) => (
                <tr key={d.department}>
                  <td>
                    <strong className="cell-primary">{d.department}</strong>
                  </td>
                  <td>{d.students}</td>
                  <td>{d.eligible_rate}%</td>
                  <td>{d.avg_cgpa}</td>
                  <td>{d.avg_coding}</td>
                  <td>{d.avg_dsa}</td>
                  <td>{d.avg_aptitude}</td>
                  <td>{d.avg_communication}</td>
                  <td>
                    <span className="pill pill-purple">{d.avg_readiness}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="table-card no-margin">
        <div className="table-heading">
          <div>
            <h2>Top Students by AI Readiness</h2>
            <p>Click any student to view full domain-fit breakdown and coaching tips</p>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Dept</th>
                <th>Readiness</th>
                <th>Tier</th>
                <th>Best-Fit Program</th>
                <th>Preference Alignment</th>
              </tr>
            </thead>
            <tbody>
              {(insights?.student_recommendations || []).slice(0, 12).map((s) => (
                <tr
                  key={s.student_id}
                  className="clickable-row"
                  onClick={() => onSelectStudent(s.student_id)}
                >
                  <td>
                    <strong className="cell-primary">{s.name}</strong>
                    <span className="cell-sub">{s.student_id}</span>
                  </td>
                  <td>{s.department}</td>
                  <td>
                    <strong>{s.readiness_score}</strong>
                  </td>
                  <td>
                    <span className="pill pill-blue">{s.readiness_tier}</span>
                  </td>
                  <td>
                    {s.best_fit_program?.program_name || "—"}{" "}
                    <span className="cell-sub-inline">
                      ({s.best_fit_program?.fit_score ?? 0}%)
                    </span>
                  </td>
                  <td>
                    <span
                      className={`pill ${
                        s.preference_alignment === "Strong Match"
                          ? "pill-green"
                          : s.preference_alignment === "Good Match"
                          ? "pill-blue"
                          : "pill-orange"
                      }`}
                    >
                      {s.preference_alignment}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
