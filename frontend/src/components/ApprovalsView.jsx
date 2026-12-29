import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  CheckCheck,
  Search,
  History,
  ShieldCheck,
} from "lucide-react";
import { apiRequest, formatDateTime } from "../api";

export default function ApprovalsView({ adminUser, onSelectStudent, onNotify, onDataChange }) {
  const [activeTab, setActiveTab] = useState("queue");
  const [allocations, setAllocations] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [reviewer, setReviewer] = useState(
    adminUser?.full_name || adminUser?.email || "Administrator"
  );
  const [remarks, setRemarks] = useState("");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectRemarks, setRejectRemarks] = useState("");
  const rejectDialogRef = useRef(null);
  const approveAllRef = useRef(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [allocRes, apprRes, logRes] = await Promise.all([
        apiRequest("/api/admin/allocations?status=proposed"),
        apiRequest("/api/approvals"),
        apiRequest("/api/audit-logs?limit=100"),
      ]);
      setAllocations(allocRes.allocations || []);
      setApprovals(apprRes.approvals || []);
      setAuditLogs(logRes.logs || []);
      setSelectedIds([]);
    } catch (err) {
      onNotify(err.message || "Could not load approvals data", "error");
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/api/admin/allocations?status=proposed"),
      apiRequest("/api/approvals"),
      apiRequest("/api/audit-logs?limit=100"),
    ])
      .then(([allocRes, apprRes, logRes]) => {
        if (!active) return;
        setAllocations(allocRes.allocations || []);
        setApprovals(apprRes.approvals || []);
        setAuditLogs(logRes.logs || []);
        setSelectedIds([]);
      })
      .catch((err) => {
        if (active) onNotify(err.message || "Could not load approvals data", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotify]);

  const filteredQueue = allocations.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      String(a.student_id).toLowerCase().includes(q) ||
      String(a.student_name).toLowerCase().includes(q) ||
      String(a.department).toLowerCase().includes(q) ||
      String(a.programs?.program_name || "").toLowerCase().includes(q) ||
      String(a.batches?.batch_name || "").toLowerCase().includes(q)
    );
  });

  const handleDecision = async (allocationId, decision, note = "") => {
    if (!reviewer.trim()) {
      onNotify("Please enter reviewer name before approving/rejecting.", "error");
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/admin/allocations/${allocationId}/decision`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          reviewed_by: reviewer.trim(),
          remarks: note || remarks || null,
        }),
      });
      onNotify(`Allocation #${allocationId} ${decision}.`);
      await loadAll();
      onDataChange?.();
    } catch (err) {
      onNotify(err.message || "Decision failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleBulkDecision = async (decision, approveAll = false) => {
    if (!reviewer.trim()) {
      onNotify("Please enter reviewer name first.", "error");
      return;
    }
    approveAllRef.current?.close();
    setBusy(true);
    try {
      const res = await apiRequest("/api/admin/allocations/bulk-decision", {
        method: "POST",
        body: JSON.stringify({
          decision,
          reviewed_by: reviewer.trim(),
          remarks: remarks || `Bulk ${decision} from Admin Portal`,
          approve_all_proposed: approveAll,
          allocation_ids: approveAll ? undefined : selectedIds,
        }),
      });
      onNotify(res.message || `Processed ${res.processed_count} allocations.`);
      await loadAll();
      onDataChange?.();
    } catch (err) {
      onNotify(err.message || "Bulk decision failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredQueue.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredQueue.map((a) => a.allocation_id));
    }
  };

  const openRejectDialog = (alloc) => {
    setRejectTarget(alloc);
    setRejectRemarks("");
    rejectDialogRef.current?.showModal();
  };

  const confirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    rejectDialogRef.current?.close();
    await handleDecision(rejectTarget.allocation_id, "rejected", rejectRemarks);
    setRejectTarget(null);
  };

  return (
    <div className="view-stack">
      <section className="panel-card">
        <div className="panel-header">
          <div className="inline-title">
            <ShieldCheck size={19} />
            <div>
              <h2>Approvals &amp; Audit Governance</h2>
              <p>Review proposed training allocations with full accountability and audit logging</p>
            </div>
          </div>
          <div className="tab-pills" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "queue"}
              className={`tab-pill ${activeTab === "queue" ? "active" : ""}`}
              onClick={() => setActiveTab("queue")}
            >
              Review Queue ({allocations.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "history"}
              className={`tab-pill ${activeTab === "history" ? "active" : ""}`}
              onClick={() => setActiveTab("history")}
            >
              Decision History ({approvals.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "audit"}
              className={`tab-pill ${activeTab === "audit" ? "active" : ""}`}
              onClick={() => setActiveTab("audit")}
            >
              <History size={13} /> Audit Logs ({auditLogs.length})
            </button>
          </div>
        </div>

        {activeTab === "queue" && (
          <div className="approval-controls">
            <label className="form-field">
              <span>Reviewer Name</span>
              <input
                type="text"
                value={reviewer}
                onChange={(e) => setReviewer(e.target.value)}
                placeholder="e.g., Dr. Kavitha (HOD)"
              />
            </label>
            <label className="form-field grow">
              <span>Default Remarks (Optional)</span>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional note attached to approval/rejection..."
              />
            </label>
            <div className="button-row align-end">
              {selectedIds.length > 0 && (
                <>
                  <button
                    className="success-button"
                    disabled={busy}
                    onClick={() => handleBulkDecision("approved", false)}
                  >
                    <CheckCircle2 size={15} /> Approve Selected ({selectedIds.length})
                  </button>
                  <button
                    className="danger-outline-button"
                    disabled={busy}
                    onClick={() => handleBulkDecision("rejected", false)}
                  >
                    <XCircle size={15} /> Reject Selected
                  </button>
                </>
              )}
              {allocations.length > 0 && (
                <button
                  className="primary-button"
                  disabled={busy}
                  onClick={() => approveAllRef.current?.showModal()}
                >
                  <CheckCheck size={15} /> Approve All ({allocations.length})
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {activeTab === "queue" && (
        <>
          <section className="filter-bar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="search"
                placeholder="Filter proposed queue by student, department, or program..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </section>

          <section className="table-card no-margin">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th className="checkbox-col">
                      <input
                        type="checkbox"
                        checked={
                          filteredQueue.length > 0 && selectedIds.length === filteredQueue.length
                        }
                        onChange={toggleSelectAll}
                        aria-label="Select all proposed allocations"
                      />
                    </th>
                    <th>Rank</th>
                    <th>Student</th>
                    <th>Dept</th>
                    <th>Program</th>
                    <th>Batch</th>
                    <th>Score</th>
                    <th>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="table-message">
                        Loading proposed allocations...
                      </td>
                    </tr>
                  ) : filteredQueue.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="table-message">
                        No proposed allocations awaiting review. You&rsquo;re all caught up!
                      </td>
                    </tr>
                  ) : (
                    filteredQueue.map((a) => (
                      <tr key={a.allocation_id}>
                        <td className="checkbox-col">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(a.allocation_id)}
                            onChange={() => toggleSelect(a.allocation_id)}
                            aria-label={`Select allocation ${a.allocation_id}`}
                          />
                        </td>
                        <td>
                          {a.rank_position ? (
                            <span className="pill pill-purple">#{a.rank_position}</span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td
                          className="clickable-cell"
                          onClick={() => onSelectStudent(a.student_id)}
                        >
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
                          <div className="button-row">
                            <button
                              type="button"
                              className="row-btn approve"
                              disabled={busy}
                              onClick={() => handleDecision(a.allocation_id, "approved")}
                            >
                              <CheckCircle2 size={14} /> Approve
                            </button>
                            <button
                              type="button"
                              className="row-btn reject"
                              disabled={busy}
                              onClick={() => openRejectDialog(a)}
                            >
                              <XCircle size={14} /> Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {activeTab === "history" && (
        <section className="table-card no-margin">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Student</th>
                  <th>Program / Batch</th>
                  <th>Decision</th>
                  <th>Reviewed By</th>
                  <th>Remarks</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {approvals.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-message">
                      No approval decisions recorded yet.
                    </td>
                  </tr>
                ) : (
                  approvals.map((ap) => (
                    <tr key={ap.approval_id}>
                      <td className="student-id">#{ap.allocation_id}</td>
                      <td>
                        <strong className="cell-primary">{ap.student_name}</strong>
                        <span className="cell-sub">
                          {ap.student_id} · {ap.department}
                        </span>
                      </td>
                      <td>
                        {ap.program_name}
                        <span className="cell-sub">{ap.batch_name}</span>
                      </td>
                      <td>
                        <span
                          className={`pill ${
                            ap.decision === "approved" ? "pill-green" : "pill-red"
                          }`}
                        >
                          {ap.decision}
                        </span>
                      </td>
                      <td>{ap.reviewed_by}</td>
                      <td className="reason-cell">{ap.remarks || "—"}</td>
                      <td>{formatDateTime(ap.approved_at || ap.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === "audit" && (
        <section className="table-card no-margin">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Performed By</th>
                  <th>Details</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="table-message">
                      No audit logs found yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log, i) => (
                    <tr key={log.log_id || i}>
                      <td>
                        <span className="pill pill-purple">{log.action_type || log.action}</span>
                      </td>
                      <td>
                        {log.entity_type} #{log.entity_id}
                      </td>
                      <td>{log.performed_by || log.user_id || "—"}</td>
                      <td className="reason-cell">
                        <code className="json-chip">
                          {typeof log.details === "string"
                            ? log.details
                            : JSON.stringify(log.details || {})}
                        </code>
                      </td>
                      <td>{formatDateTime(log.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <dialog
        ref={rejectDialogRef}
        className="modal-dialog modal-sm"
        onClick={(e) => {
          if (e.target === rejectDialogRef.current) rejectDialogRef.current.close();
        }}
        aria-labelledby="reject-modal-title"
      >
        <form className="modal-inner" onSubmit={confirmReject}>
          <div className="modal-header">
            <h2 id="reject-modal-title">Reject Allocation</h2>
          </div>
          <div className="modal-body">
            <p className="modal-copy">
              Rejecting allocation for <strong>{rejectTarget?.student_name}</strong> (
              {rejectTarget?.student_id}). Add an optional reason below:
            </p>
            <label className="form-field">
              <span>Rejection Remarks</span>
              <input
                type="text"
                value={rejectRemarks}
                onChange={(e) => setRejectRemarks(e.target.value)}
                placeholder="e.g., Reassign to alternate batch"
                autoFocus
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="refresh-button"
                onClick={() => rejectDialogRef.current?.close()}
              >
                Cancel
              </button>
              <button type="submit" className="danger-button">
                Confirm Reject
              </button>
            </div>
          </div>
        </form>
      </dialog>

      <dialog
        ref={approveAllRef}
        className="modal-dialog modal-sm"
        onClick={(e) => {
          if (e.target === approveAllRef.current) approveAllRef.current.close();
        }}
        aria-labelledby="approve-all-title"
      >
        <div className="modal-inner">
          <div className="modal-header">
            <h2 id="approve-all-title">Approve All Proposed Allocations?</h2>
          </div>
          <div className="modal-body">
            <p className="modal-copy">
              You are about to approve all <strong>{allocations.length}</strong> proposed
              allocations under reviewer <strong>{reviewer || "Administrator"}</strong>.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="refresh-button"
                onClick={() => approveAllRef.current?.close()}
              >
                Cancel
              </button>
              <button
                type="button"
                className="success-button"
                onClick={() => handleBulkDecision("approved", true)}
              >
                Yes, Approve All
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
