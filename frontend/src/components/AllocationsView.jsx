import { useCallback, useEffect, useRef, useState } from "react";
import {
  GraduationCap,
  Play,
  Trash2,
  Search,
  Download,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { apiRequest, exportToCsv, formatDateTime, PROGRAMS } from "../api";

export default function AllocationsView({ onSelectStudent, onNotify, onDataChange }) {
  const [allocations, setAllocations] = useState([]);
  const [batches, setBatches] = useState([]);
  const [summary, setSummary] = useState({ total: 0, proposed: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [programFilter, setProgramFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [unallocated, setUnallocated] = useState([]);
  const confirmDialogRef = useRef(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: statusFilter });
      if (programFilter !== "All") params.set("program_id", programFilter);
      if (search.trim()) params.set("search", search.trim());

      const [allocRes, batchRes] = await Promise.all([
        apiRequest(`/api/admin/allocations?${params.toString()}`),
        apiRequest("/api/batches"),
      ]);
      setAllocations(allocRes.allocations || []);
      setSummary(allocRes.summary || { total: 0, proposed: 0, approved: 0, rejected: 0 });
      setBatches(batchRes.batches || []);
    } catch (err) {
      onNotify(err.message || "Could not load allocations", "error");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, programFilter, search, onNotify]);

  useEffect(() => {
    const timer = setTimeout(loadData, 180);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleGenerate = async () => {
    setRunning(true);
    try {
      const res = await apiRequest("/api/allocations/generate", {
        method: "POST",
        body: JSON.stringify({ performed_by: "Administrator" }),
      });
      setUnallocated(res.unallocated_students || []);
      onNotify(
        `Generated ${res.proposed_allocations} proposed allocations (${res.unallocated_count} unallocated).`
      );
      await loadData();
      onDataChange?.();
    } catch (err) {
      onNotify(err.message || "Allocation generation failed", "error");
    } finally {
      setRunning(false);
    }
  };

  const handleClearProposed = async () => {
    confirmDialogRef.current?.close();
    setRunning(true);
    try {
      const res = await apiRequest("/api/admin/allocations/proposed", {
        method: "DELETE",
        body: JSON.stringify({ performed_by: "Administrator" }),
      });
      onNotify(res.message || "Cleared proposed allocations.");
      setUnallocated([]);
      await loadData();
      onDataChange?.();
    } catch (err) {
      onNotify(err.message || "Could not clear proposed allocations", "error");
    } finally {
      setRunning(false);
    }
  };

  const handleExport = () => {
    exportToCsv("pep-hope-allocations.csv", allocations, [
      { label: "Allocation ID", key: "allocation_id" },
      { label: "Rank", key: "rank_position" },
      { label: "Student ID", key: "student_id" },
      { label: "Student Name", key: "student_name" },
      { label: "Department", key: "department" },
      { label: "Program", value: (r) => r.programs?.program_name || r.program_id },
      { label: "Batch", value: (r) => r.batches?.batch_name || r.batch_id },
      { label: "Status", key: "allocation_status" },
      { label: "Total Score", key: "total_score" },
      { label: "Allocated At", key: "allocated_at" },
    ]);
    onNotify(`Exported ${allocations.length} allocation rows.`);
  };

  return (
    <div className="view-stack">
      <section className="panel-card">
        <div className="panel-header">
          <div className="inline-title">
            <GraduationCap size={19} />
            <div>
              <h2>Training Batch Allocation Engine</h2>
              <p>Assigns ranked eligible students to preferred program batches respecting seat limits</p>
            </div>
          </div>
          <div className="button-row">
            <button className="refresh-button" onClick={loadData} disabled={loading}>
              <RefreshCw size={15} className={loading ? "spin" : ""} /> Refresh
            </button>
            <button className="refresh-button" onClick={handleExport} disabled={!allocations.length}>
              <Download size={15} /> Export CSV
            </button>
            {summary.proposed > 0 && (
              <button
                className="danger-outline-button"
                onClick={() => confirmDialogRef.current?.showModal()}
                disabled={running}
              >
                <Trash2 size={15} /> Clear Proposed ({summary.proposed})
              </button>
            )}
            <button className="primary-button" onClick={handleGenerate} disabled={running}>
              <Play size={15} /> {running ? "Allocating..." : "Generate Allocations"}
            </button>
          </div>
        </div>

        <div className="batch-grid">
          {batches.map((b) => {
            const pct = b.capacity > 0 ? Math.min(100, Math.round((b.allocated / b.capacity) * 100)) : 0;
            const approvedPct =
              b.capacity > 0 ? Math.min(100, Math.round((b.approved / b.capacity) * 100)) : 0;
            return (
              <div key={b.batch_id} className="batch-card">
                <div className="batch-card-top">
                  <strong>{b.batch_name}</strong>
                  <span className="pill pill-purple">{b.program_name}</span>
                </div>
                <div className="batch-numbers">
                  <span>
                    <strong>{b.allocated}</strong> / {b.capacity} seats filled
                  </span>
                  <span className={b.remaining === 0 ? "text-red" : "text-green"}>
                    {b.remaining} left
                  </span>
                </div>
                <div className="progress-track stacked">
                  <div
                    className="progress-fill"
                    style={{ width: `${approvedPct}%`, background: "#1caa72" }}
                    title={`Approved: ${b.approved}`}
                  />
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.max(0, pct - approvedPct)}%`,
                      background: "#e8953c",
                    }}
                    title={`Proposed: ${b.proposed}`}
                  />
                </div>
                <div className="batch-legend">
                  <span>Approved: {b.approved}</span>
                  <span>Proposed: {b.proposed}</span>
                  <span>Rejected: {b.rejected}</span>
                </div>
              </div>
            );
          })}
          {!batches.length && !loading && (
            <p className="table-message">No batches configured in Supabase yet.</p>
          )}
        </div>
      </section>

      {unallocated.length > 0 && (
        <section className="warning-banner">
          <AlertTriangle size={18} />
          <div>
            <strong>{unallocated.length} eligible student(s) could not be allocated:</strong>{" "}
            {unallocated
              .slice(0, 6)
              .map((u) => `${u.student_id} (Rank #${u.rank_position})`)
              .join(", ")}
            {unallocated.length > 6 ? " ..." : ""}
          </div>
        </section>
      )}

      <section className="filter-bar">
        <div className="tab-pills" role="tablist">
          {[
            { id: "all", label: `All (${summary.total})` },
            { id: "proposed", label: `Proposed (${summary.proposed})` },
            { id: "approved", label: `Approved (${summary.approved})` },
            { id: "rejected", label: `Rejected (${summary.rejected})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              className={`tab-pill ${statusFilter === tab.id ? "active" : ""}`}
              onClick={() => setStatusFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search student, program, or batch..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          value={programFilter}
          onChange={(e) => setProgramFilter(e.target.value)}
          aria-label="Filter by program"
        >
          <option value="All">All Programs</option>
          {PROGRAMS.map((p) => (
            <option key={p.program_id} value={p.program_id}>
              {p.program_name}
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
                <th>Program</th>
                <th>Batch</th>
                <th>Merit Score</th>
                <th>Status</th>
                <th>Allocated At</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="table-message">
                    Loading allocations...
                  </td>
                </tr>
              ) : allocations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="table-message">
                    No allocations found. Click &ldquo;Generate Allocations&rdquo; to propose batch
                    assignments.
                  </td>
                </tr>
              ) : (
                allocations.map((a) => (
                  <tr
                    key={a.allocation_id}
                    className="clickable-row"
                    onClick={() => onSelectStudent(a.student_id)}
                  >
                    <td>
                      {a.rank_position ? (
                        <span className="pill pill-purple">#{a.rank_position}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <strong className="cell-primary">{a.student_name}</strong>
                      <span className="cell-sub">{a.student_id}</span>
                    </td>
                    <td>{a.department}</td>
                    <td>{a.programs?.program_name || a.program_id}</td>
                    <td>{a.batches?.batch_name || a.batch_id}</td>
                    <td>
                      <strong>{a.total_score ?? "—"}</strong>
                    </td>
                    <td>
                      <span
                        className={`pill ${
                          a.allocation_status === "approved"
                            ? "pill-green"
                            : a.allocation_status === "rejected"
                            ? "pill-red"
                            : "pill-orange"
                        }`}
                      >
                        {a.allocation_status}
                      </span>
                    </td>
                    <td>{formatDateTime(a.allocated_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <dialog
        ref={confirmDialogRef}
        className="modal-dialog modal-sm"
        onClick={(e) => {
          if (e.target === confirmDialogRef.current) confirmDialogRef.current.close();
        }}
        aria-labelledby="clear-proposed-title"
      >
        <div className="modal-inner">
          <div className="modal-header">
            <h2 id="clear-proposed-title">Clear Proposed Allocations?</h2>
          </div>
          <div className="modal-body">
            <p className="modal-copy">
              This will remove all <strong>{summary.proposed}</strong> unreviewed proposed
              allocation(s). Approved and rejected decisions will remain untouched.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="refresh-button"
                onClick={() => confirmDialogRef.current?.close()}
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={handleClearProposed}
              >
                Yes, Clear Proposed
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
