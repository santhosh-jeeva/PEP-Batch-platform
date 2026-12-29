import { useCallback, useEffect, useState } from "react";
import { Trophy, Play, Search, Download, ChevronLeft, ChevronRight } from "lucide-react";
import { apiRequest, DEPARTMENTS, exportToCsv, formatDateTime } from "../api";

export default function RankingsView({ onSelectStudent, onNotify, onDataChange }) {
  const [rankings, setRankings] = useState([]);
  const [topThree, setTopThree] = useState([]);
  const [summary, setSummary] = useState({
    rankedCount: 0,
    highestScore: 0,
    averageScore: 0,
    lastRankedAt: null,
  });
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [department, setDepartment] = useState("All");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });

  const [weights, setWeights] = useState({ coding: 40, dsa: 30, aptitude: 20, cgpa: 10 });
  const weightTotal =
    Number(weights.coding || 0) +
    Number(weights.dsa || 0) +
    Number(weights.aptitude || 0) +
    Number(weights.cgpa || 0);

  const loadRankings = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (department !== "All") params.set("department", department);
      if (search.trim()) params.set("search", search.trim());

      const [data, topData] = await Promise.all([
        apiRequest(`/api/rankings?${params.toString()}`),
        apiRequest("/api/rankings?page=1&limit=3"),
      ]);
      setRankings(data.rankings || []);
      setSummary(data.summary || {});
      setMeta({ total: data.total || 0, totalPages: data.totalPages || 1 });
      setTopThree(topData.rankings || []);
    } catch (err) {
      onNotify(err.message || "Could not load rankings", "error");
    } finally {
      setLoading(false);
    }
  }, [page, department, search, onNotify]);

  useEffect(() => {
    const timer = setTimeout(loadRankings, 180);
    return () => clearTimeout(timer);
  }, [loadRankings]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (Math.abs(weightTotal - 100) > 0.01) {
      onNotify("Ranking weights must add up to exactly 100%.", "error");
      return;
    }
    setRunning(true);
    try {
      const res = await apiRequest("/api/rankings/generate", {
        method: "POST",
        body: JSON.stringify({
          weights: {
            coding: Number(weights.coding) / 100,
            dsa: Number(weights.dsa) / 100,
            aptitude: Number(weights.aptitude) / 100,
            cgpa: Number(weights.cgpa) / 100,
          },
        }),
      });
      onNotify(
        `Ranked ${res.ranked_count} eligible students (skipped ${res.skipped_missing_data || 0} missing data).`
      );
      setPage(1);
      await loadRankings();
      onDataChange?.();
    } catch (err) {
      onNotify(err.message || "Ranking generation failed", "error");
    } finally {
      setRunning(false);
    }
  };

  const handleExport = async () => {
    try {
      const params = new URLSearchParams({ limit: "all" });
      if (department !== "All") params.set("department", department);
      if (search.trim()) params.set("search", search.trim());
      const data = await apiRequest(`/api/rankings?${params.toString()}`);
      exportToCsv("pep-hope-rankings.csv", data.rankings || [], [
        { label: "Rank", key: "rank_position" },
        { label: "Student ID", key: "student_id" },
        { label: "Name", key: "name" },
        { label: "Department", key: "department" },
        { label: "CGPA", key: "cgpa" },
        { label: "Coding", key: "coding_score" },
        { label: "DSA", key: "dsa_score" },
        { label: "Aptitude", key: "aptitude_score" },
        { label: "Preferred Domain", key: "preferred_domain" },
        { label: "Total Score", key: "total_score" },
      ]);
      onNotify(`Exported ${data.rankings?.length || 0} ranked records.`);
    } catch (err) {
      onNotify(err.message || "Export failed", "error");
    }
  };

  return (
    <div className="view-stack">
      <section className="panel-card">
        <div className="panel-header">
          <div className="inline-title">
            <Trophy size={18} />
            <div>
              <h2>Merit Ranking Formula</h2>
              <p>
                Rank eligible students by weighted performance (last updated:{" "}
                {formatDateTime(summary.lastRankedAt)})
              </p>
            </div>
          </div>
          <button className="refresh-button" onClick={handleExport}>
            <Download size={15} /> Export CSV
          </button>
        </div>

        <form className="rule-form" onSubmit={handleGenerate}>
          <label className="form-field">
            <span>Coding (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              value={weights.coding}
              onChange={(e) => setWeights({ ...weights, coding: e.target.value })}
            />
          </label>
          <label className="form-field">
            <span>DSA (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              value={weights.dsa}
              onChange={(e) => setWeights({ ...weights, dsa: e.target.value })}
            />
          </label>
          <label className="form-field">
            <span>Aptitude (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              value={weights.aptitude}
              onChange={(e) => setWeights({ ...weights, aptitude: e.target.value })}
            />
          </label>
          <label className="form-field">
            <span>CGPA×10 (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              value={weights.cgpa}
              onChange={(e) => setWeights({ ...weights, cgpa: e.target.value })}
            />
          </label>
          <button type="submit" className="primary-button" disabled={running}>
            <Play size={15} /> {running ? "Ranking..." : `Generate (${weightTotal}%)`}
          </button>
        </form>
        {Math.abs(weightTotal - 100) > 0.01 && (
          <p className="inline-warning">Weights currently sum to {weightTotal}%. Must equal 100%.</p>
        )}
      </section>

      {topThree.length > 0 && (
        <section className="podium-grid">
          {topThree.map((item, idx) => (
            <button
              key={item.student_id}
              type="button"
              className={`podium-card podium-${idx + 1}`}
              onClick={() => onSelectStudent(item.student_id)}
            >
              <div className="podium-badge">#{item.rank_position}</div>
              <div className="podium-info">
                <strong>{item.name}</strong>
                <span>
                  {item.student_id} · {item.department}
                </span>
              </div>
              <div className="podium-score">
                <h3>{item.total_score}</h3>
                <span>Merit Score</span>
              </div>
            </button>
          ))}
        </section>
      )}

      <section className="stats-grid three-col">
        <div className="stat-card compact">
          <p>Ranked Eligible Students</p>
          <h3>{summary.rankedCount ?? 0}</h3>
          <span>Ready for batch allocation</span>
        </div>
        <div className="stat-card compact">
          <p>Highest Score</p>
          <h3 className="text-purple">{summary.highestScore ?? 0}</h3>
          <span>Rank #1 benchmark</span>
        </div>
        <div className="stat-card compact">
          <p>Average Merit Score</p>
          <h3 className="text-green">{summary.averageScore ?? 0}</h3>
          <span>Across eligible cohort</span>
        </div>
      </section>

      <section className="filter-bar">
        <div className="search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search ranked students by ID, name, or track..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          value={department}
          onChange={(e) => {
            setDepartment(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by department"
        >
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d === "All" ? "All Departments" : d}
            </option>
          ))}
        </select>
      </section>

      <section className="table-card no-margin">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Student</th>
                <th>Dept</th>
                <th>Coding</th>
                <th>DSA</th>
                <th>Aptitude</th>
                <th>CGPA</th>
                <th>Preferred Track</th>
                <th>Total Score</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="table-message">
                    Loading rankings...
                  </td>
                </tr>
              ) : rankings.length === 0 ? (
                <tr>
                  <td colSpan={9} className="table-message">
                    No rankings available yet. Run Eligibility Evaluation, then click &ldquo;Generate&rdquo;.
                  </td>
                </tr>
              ) : (
                rankings.map((r) => (
                  <tr
                    key={r.student_id}
                    className="clickable-row"
                    onClick={() => onSelectStudent(r.student_id)}
                  >
                    <td>
                      <span
                        className={`pill ${
                          r.rank_position <= 3 ? "pill-orange" : "pill-purple"
                        }`}
                      >
                        #{r.rank_position}
                      </span>
                    </td>
                    <td>
                      <strong className="cell-primary">{r.name}</strong>
                      <span className="cell-sub">{r.student_id}</span>
                    </td>
                    <td>{r.department}</td>
                    <td>{r.coding_score ?? "—"}</td>
                    <td>{r.dsa_score ?? "—"}</td>
                    <td>{r.aptitude_score ?? "—"}</td>
                    <td>{r.cgpa ?? "—"}</td>
                    <td>{r.preferred_domain || "—"}</td>
                    <td>
                      <div className="score-inline">
                        <strong>{r.total_score}</strong>
                        <div className="progress-track mini">
                          <div
                            className="progress-fill"
                            style={{
                              width: `${Math.min(100, Number(r.total_score || 0))}%`,
                              background: "#7164ec",
                            }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination-bar">
          <span>
            Page {page} of {meta.totalPages} ({meta.total} total)
          </span>
          <div className="button-row">
            <button
              className="refresh-button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft size={15} /> Prev
            </button>
            <button
              className="refresh-button"
              disabled={page >= meta.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
