import { useCallback, useEffect, useState } from "react";
import { Search, Download, Eye, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { apiRequest, DEPARTMENTS, exportToCsv } from "../api";

export default function StudentsView({ onSelectStudent, onNotify }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("All");
  const [year, setYear] = useState("All");
  const [internship, setInternship] = useState("All");
  const [eligibility, setEligibility] = useState("All");
  const [sortBy, setSortBy] = useState("student_id");
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const limit = 20;

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        sortBy,
        sortDir,
      });
      if (search.trim()) params.set("search", search.trim());
      if (department !== "All") params.set("department", department);
      if (year !== "All") params.set("year", year);
      if (internship !== "All") params.set("internship", internship);
      if (eligibility !== "All") params.set("eligibility", eligibility);

      const data = await apiRequest(`/api/students?${params.toString()}`);
      setStudents(data.students || []);
      setMeta({ total: data.total || 0, totalPages: data.totalPages || 1 });
    } catch (err) {
      onNotify(err.message || "Failed to load students", "error");
    } finally {
      setLoading(false);
    }
  }, [page, search, department, year, internship, eligibility, sortBy, sortDir, onNotify]);

  useEffect(() => {
    const timer = setTimeout(loadStudents, 200);
    return () => clearTimeout(timer);
  }, [loadStudents]);

  const handleSort = (col) => {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(col);
      setSortDir(col === "student_id" || col === "name" ? "asc" : "desc");
    }
    setPage(1);
  };

  const handleExport = async () => {
    try {
      const params = new URLSearchParams({ limit: "all", sortBy, sortDir });
      if (search.trim()) params.set("search", search.trim());
      if (department !== "All") params.set("department", department);
      if (year !== "All") params.set("year", year);
      if (internship !== "All") params.set("internship", internship);
      if (eligibility !== "All") params.set("eligibility", eligibility);
      const data = await apiRequest(`/api/students?${params.toString()}`);
      exportToCsv("pep-hope-students.csv", data.students || [], [
        { label: "Student ID", key: "student_id" },
        { label: "Name", key: "name" },
        { label: "Department", key: "department" },
        { label: "Year", key: "year" },
        { label: "CGPA", key: "cgpa" },
        { label: "Attendance", key: "attendance" },
        { label: "Coding", key: "coding_score" },
        { label: "DSA", key: "dsa_score" },
        { label: "Aptitude", key: "aptitude_score" },
        { label: "Communication", key: "communication_score" },
        { label: "Projects", key: "projects_count" },
        { label: "Internship", key: "internship_experience" },
        { label: "Preferred Domain", key: "preferred_domain" },
        { label: "Eligible", value: (r) => (r.is_eligible === null ? "Pending" : r.is_eligible ? "Yes" : "No") },
        { label: "Rank", key: "rank_position" },
        { label: "Allocation Status", key: "allocation_status" },
      ]);
      onNotify(`Exported ${data.students?.length || 0} student records to CSV.`);
    } catch (err) {
      onNotify(err.message || "Export failed", "error");
    }
  };

  const sortArrow = (col) => (sortBy === col ? (sortDir === "asc" ? " ↑" : " ↓") : "");

  return (
    <div className="view-stack">
      <div className="section-heading no-top">
        <div>
          <h2>Student Directory</h2>
          <p>{meta.total} matching student record(s) with scores, eligibility &amp; allocation status</p>
        </div>
        <div className="button-row">
          <button className="refresh-button" onClick={loadStudents} disabled={loading}>
            <RefreshCw size={15} className={loading ? "spin" : ""} /> Refresh
          </button>
          <button className="primary-button" onClick={handleExport}>
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      <section className="filter-bar">
        <div className="search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search by ID, name, department, or domain..."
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
        <select
          value={year}
          onChange={(e) => {
            setYear(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by year"
        >
          <option value="All">All Years</option>
          <option value="3">Year 3</option>
          <option value="4">Year 4</option>
        </select>
        <select
          value={internship}
          onChange={(e) => {
            setInternship(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by internship experience"
        >
          <option value="All">Internship: Any</option>
          <option value="yes">With Internship</option>
          <option value="no">No Internship</option>
        </select>
        <select
          value={eligibility}
          onChange={(e) => {
            setEligibility(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by eligibility"
        >
          <option value="All">Eligibility: Any</option>
          <option value="eligible">Eligible</option>
          <option value="not_eligible">Not Eligible</option>
          <option value="pending">Pending Evaluation</option>
        </select>
      </section>

      <section className="table-card no-margin">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th className="sortable" onClick={() => handleSort("student_id")}>
                  ID{sortArrow("student_id")}
                </th>
                <th className="sortable" onClick={() => handleSort("name")}>
                  Name{sortArrow("name")}
                </th>
                <th>Dept / Year</th>
                <th className="sortable" onClick={() => handleSort("cgpa")}>
                  CGPA{sortArrow("cgpa")}
                </th>
                <th className="sortable" onClick={() => handleSort("attendance")}>
                  Attend.{sortArrow("attendance")}
                </th>
                <th className="sortable" onClick={() => handleSort("coding_score")}>
                  Coding{sortArrow("coding_score")}
                </th>
                <th className="sortable" onClick={() => handleSort("dsa_score")}>
                  DSA{sortArrow("dsa_score")}
                </th>
                <th className="sortable" onClick={() => handleSort("aptitude_score")}>
                  Apt.{sortArrow("aptitude_score")}
                </th>
                <th>Preference</th>
                <th>Eligibility</th>
                <th>Rank</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={12} className="table-message">
                    Loading students...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={12} className="table-message">
                    No students match the selected filters.
                  </td>
                </tr>
              ) : (
                students.map((s) => (
                  <tr
                    key={s.student_id}
                    className="clickable-row"
                    onClick={() => onSelectStudent(s.student_id)}
                  >
                    <td className="student-id">{s.student_id}</td>
                    <td>
                      <strong className="cell-primary">{s.name}</strong>
                    </td>
                    <td>
                      {s.department} <span className="cell-sub-inline">Y{s.year}</span>
                    </td>
                    <td>
                      <span className="cgpa-pill">{s.cgpa}</span>
                    </td>
                    <td>{s.attendance}%</td>
                    <td>{s.coding_score ?? "—"}</td>
                    <td>{s.dsa_score ?? "—"}</td>
                    <td>{s.aptitude_score ?? "—"}</td>
                    <td>{s.preferred_domain || "—"}</td>
                    <td>
                      {s.is_eligible === true ? (
                        <span className="pill pill-green">Eligible</span>
                      ) : s.is_eligible === false ? (
                        <span className="pill pill-red">Ineligible</span>
                      ) : (
                        <span className="pill pill-gray">Pending</span>
                      )}
                    </td>
                    <td>{s.rank_position ? `#${s.rank_position}` : "—"}</td>
                    <td>
                      <button
                        type="button"
                        className="row-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectStudent(s.student_id);
                        }}
                      >
                        <Eye size={14} /> Profile
                      </button>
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
