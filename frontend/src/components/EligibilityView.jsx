import { useCallback, useEffect, useState } from "react";
import {
  Play,
  CheckCircle2,
  XCircle,
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";
import { apiRequest, DEPARTMENTS, exportToCsv } from "../api";

export default function EligibilityView({ onSelectStudent, onNotify, onDataChange }) {
  const [results, setResults] = useState([]);
  const [summary, setSummary] = useState({
    totalStudents: 0,
    evaluated: 0,
    eligible: 0,
    notEligible: 0,
    passRate: 0,
  });
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [department, setDepartment] = useState("All");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });

  const [minCgpa, setMinCgpa] = useState("7.0");
  const [minAttendance, setMinAttendance] = useState("75");
  const [minAvgScore, setMinAvgScore] = useState("50");

  const loadEligibility = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        status: statusFilter,
        page: String(page),
        limit: "25",
      });
      if (department !== "All") params.set("department", department);
      if (search.trim()) params.set("search", search.trim());
      const data = await apiRequest(`/api/eligibility?${params.toString()}`);
      setResults(data.results || []);
      setSummary(data.summary || {});
      setMeta({ total: data.total || 0, totalPages: data.totalPages || 1 });
    } catch (err) {
      onNotify(err.message || "Could not load eligibility results", "error");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, department, search, page, onNotify]);

  useEffect(() => {
    const timer = setTimeout(loadEligibility, 180);
    return () => clearTimeout(timer);
  }, [loadEligibility]);

  const handleEvaluate = async (e) => {
    e.preventDefault();
    setRunning(true);
    try {
      const data = await apiRequest("/api/eligibility/evaluate", {
        method: "POST",
        body: JSON.stringify({
          min_cgpa: Number(minCgpa),
          min_attendance: Number(minAttendance),
          min_avg_score: Number(minAvgScore),
        }),
      });
      onNotify(
        `Evaluated ${data.total_evaluated} students: ${data.eligible} eligible, ${data.not_eligible} not eligible.`
      );
      setPage(1);
      await loadEligibility();
      onDataChange?.();
    } catch (err) {
      onNotify(err.message || "Eligibility evaluation failed", "error");
    } finally {
      setRunning(false);
    }
  };

  const handleExport = async () => {
    try {
      const params = new URLSearchParams({ status: statusFilter, limit: "all" });
      if (department !== "All") params.set("department", department);
      if (search.trim()) params.set("search", search.trim());
      const data = await apiRequest(`/api/eligibility?${params.toString()}`);
      exportToCsv("pep-hope-eligibility.csv", data.results || [], [
        { label: "Student ID", key: "student_id" },
        { label: "Name", key: "name" },
        { label: "Department", key: "department" },
        { label: "CGPA", key: "cgpa" },
        { label: "Attendance", key: "attendance" },
        { label: "Avg Assessment Score", key: "eligibility_score" },
        { label: "Eligible", value: (r) => (r.is_eligible ? "Eligible" : "Not Eligible") },
        { label: "Reason", key: "reason" },
      ]);
      onNotify(`Exported ${data.results?.length || 0} eligibility records.`);
    } catch (err) {
      onNotify(err.message || "Export failed", "error");
    }
  };

  return (
    <div className="view-stack">
      <section className="panel-card">
        <div className="panel-header">
          <div className="inline-title">
            <SlidersHorizontal size={18} />
            <div>
              <h2>Eligibility Rule Engine</h2>
              <p>Configure thresholds and evaluate all students against selection criteria</p>
            </div>
          </div>
          <button className="refresh-button" onClick={handleExport}>
            <Download size={15} /> Export CSV
          </button>
        </div>

        <form className="rule-form" onSubmit={handleEvaluate}>
          <label className="form-field">
            <span>Minimum CGPA</span>
            <input
              type="number"
              step="0.1"
              min="0"
              max="10"
              value={minCgpa}
              onChange={(e) => setMinCgpa(e.target.value)}
              required
            />
          </label>
          <label className="form-field">
            <span>Minimum Attendance (%)</span>
            <input
              type="number"
              step="1"
              min="0"
              max="100"
              value={minAttendance}
              onChange={(e) => setMinAttendance(e.target.value)}
              required
            />
          </label>
          <label className="form-field">
            <span>Min Avg Assessment Score</span>
            <input
              type="number"
              step="1"
              min="0"
              max="100"
              value={minAvgScore}
              onChange={(e) => setMinAvgScore(e.target.value)}
              required
            />
          </label>
          <button type="submit" className="primary-button" disabled={running}>
            <Play size={15} /> {running ? "Evaluating..." : "Run Evaluation"}
          </button>
        </form>
      </section>

      <section className="stats-grid">
        <div className="stat-card compact">
          <p>Evaluated</p>
          <h3>{summary.evaluated ?? 0}</h3>
          <span>of {summary.totalStudents ?? 0} total students</span>
        </div>
        <div className="stat-card compact">
          <p>Eligible</p>
          <h3 className="text-green">{summary.eligible ?? 0}</h3>
          <span>Passed all criteria</span>
        </div>
        <div className="stat-card compact">
          <p>Not Eligible</p>
          <h3 className="text-red">{summary.notEligible ?? 0}</h3>
          <span>Require attention</span>
        </div>
        <div className="stat-card compact">
          <p>Pass Rate</p>
          <h3 className="text-purple">{summary.passRate ?? 0}%</h3>
          <span>Overall qualification rate</span>
        </div>
      </section>

      <section className="filter-bar">
        <div className="tab-pills" role="tablist">
          {[
            { id: "all", label: "All" },
            { id: "eligible", label: "Eligible" },
            { id: "not_eligible", label: "Not Eligible" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              className={`tab-pill ${statusFilter === tab.id ? "active" : ""}`}
              onClick={() => {
                setStatusFilter(tab.id);
                setPage(1);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search by student ID, name, or reason..."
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
                <th>Student ID</th>
                <th>Name</th>
                <th>Dept</th>
                <th>CGPA</th>
                <th>Attendance</th>
                <th>Avg Score</th>
                <th>Status</th>
                <th>Evaluation Reason</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="table-message">
                    Loading eligibility results...
                  </td>
                </tr>
              ) : results.length === 0 ? (
                <tr>
                  <td colSpan={8} className="table-message">
                    No eligibility records found. Click &ldquo;Run Evaluation&rdquo; above to
                    evaluate students.
                  </td>
                </tr>
              ) : (
                results.map((r) => (
                  <tr
                    key={r.student_id}
                    className="clickable-row"
                    onClick={() => onSelectStudent(r.student_id)}
                  >
                    <td className="student-id">{r.student_id}</td>
                    <td>
                      <strong className="cell-primary">{r.name}</strong>
                    </td>
                    <td>{r.department}</td>
                    <td>{r.cgpa ?? "—"}</td>
                    <td>{r.attendance != null ? `${r.attendance}%` : "—"}</td>
                    <td>
                      <strong>{r.eligibility_score ?? "—"}</strong>
                    </td>
                    <td>
                      <span className={`pill ${r.is_eligible ? "pill-green" : "pill-red"}`}>
                        {r.is_eligible ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                        {r.is_eligible ? "Eligible" : "Not Eligible"}
                      </span>
                    </td>
                    <td className="reason-cell">{r.reason}</td>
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
