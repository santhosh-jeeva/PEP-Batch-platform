const express = require("express");
const cors = require("cors");
require("dotenv").config();

const supabase = require("./supabase");
const {
  normalizeEmail,
  isValidEmail,
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
  isMissingTableError,
} = require("./auth");
const {
  DEFAULT_PROGRAMS,
  checkAiHealth,
  getStudentRecommendation,
  getCohortInsights,
} = require("./aiClient");

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: "2mb" }));

// Helpers
async function writeAuditLog(action_type, entity_type, entity_id, performed_by, details = {}) {
  try {
    const { error } = await supabase.from("audit_logs").insert({
      action_type,
      entity_type,
      entity_id: String(entity_id),
      performed_by: (performed_by || "Administrator").trim(),
      details,
    });
    if (error) {
      console.error("Audit log error:", error.message);
    }
  } catch (err) {
    console.error("Audit log exception:", err.message);
  }
}

function paginate(items, req) {
  const limitParam = req.query.limit;
  if (limitParam === "all") {
    return {
      rows: items,
      total: items.length,
      page: 1,
      limit: items.length,
      totalPages: 1,
    };
  }
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(1000, Math.max(1, parseInt(limitParam, 10) || 25));
  const start = (page - 1) * limit;
  return {
    rows: items.slice(start, start + limit),
    total: items.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(items.length / limit)),
  };
}

function normalizeSearch(value) {
  return String(value || "").trim().toLowerCase();
}

function isInternshipYes(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value > 0;
  return ["yes", "true", "1", "y"].includes(String(value || "").trim().toLowerCase());
}

async function fetchCoreDatasets() {
  const [
    studentsRes,
    assessmentsRes,
    eligibilityRes,
    rankingsRes,
    preferencesRes,
    programsRes,
    batchesRes,
    allocationsRes,
  ] = await Promise.all([
    supabase.from("students").select("*").order("student_id", { ascending: true }),
    supabase.from("assesments").select("student_id, coding_score, dsa_score, aptitude_score"),
    supabase.from("eligibility_results").select("student_id, is_eligible, eligibility_score, reason"),
    supabase.from("rankings").select("student_id, total_score, rank_position, ranked_at").order("rank_position", { ascending: true }),
    supabase.from("preferences").select("student_id, program_id, preference_rank").order("preference_rank", { ascending: true }),
    supabase.from("programs").select("*").order("program_id", { ascending: true }),
    supabase.from("batches").select("batch_id, program_id, batch_name, capacity").order("batch_id", { ascending: true }),
    supabase.from("allocations").select("allocation_id, student_id, program_id, batch_id, allocation_status, allocated_at").order("allocation_id", { ascending: true }),
  ]);

  if (studentsRes.error) throw studentsRes.error;
  if (assessmentsRes.error) throw assessmentsRes.error;
  if (eligibilityRes.error) throw eligibilityRes.error;
  if (rankingsRes.error) throw rankingsRes.error;
  if (preferencesRes.error) throw preferencesRes.error;
  if (programsRes.error) throw programsRes.error;
  if (batchesRes.error) throw batchesRes.error;
  if (allocationsRes.error) throw allocationsRes.error;

  return {
    students: studentsRes.data || [],
    assessments: assessmentsRes.data || [],
    eligibility: eligibilityRes.data || [],
    rankings: rankingsRes.data || [],
    preferences: preferencesRes.data || [],
    programs: (programsRes.data || []).length ? programsRes.data : DEFAULT_PROGRAMS,
    batches: batchesRes.data || [],
    allocations: allocationsRes.data || [],
  };
}

// ---------------------------------------------------------------------------
// Health & Public Auth Routes
// ---------------------------------------------------------------------------
app.get("/", (req, res) => {
  res.json({
    message: "PEP-HOPE Backend is running!",
    status: "success",
    version: "2.1.0",
  });
});

app.get("/api/ai/health", async (req, res) => {
  const status = await checkAiHealth();
  res.json({ status: "success", ...status });
});

function formatPublicUser(row) {
  return {
    admin_id: row.admin_id,
    full_name: row.full_name,
    email: row.email,
    role: row.role || "Administrator",
    created_at: row.created_at,
    last_login_at: row.last_login_at,
  };
}

app.post("/api/auth/register", async (req, res) => {
  try {
    const fullName = String(req.body?.full_name || "").trim();
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({
        status: "error",
        message: "Please enter your full name (at least 2 characters).",
      });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({
        status: "error",
        message: "Please enter a valid email address.",
      });
    }
    if (password.length < 6) {
      return res.status(400).json({
        status: "error",
        message: "Password must be at least 6 characters long.",
      });
    }

    const { data: existing, error: findError } = await supabase
      .from("admin_users")
      .select("admin_id")
      .eq("email", email)
      .maybeSingle();

    if (findError) {
      if (isMissingTableError(findError)) {
        return res.status(503).json({
          status: "error",
          code: "AUTH_TABLE_MISSING",
          message:
            "The admin_users table has not been created in Supabase yet. Run the admin_users SQL from database/schema.sql in Supabase SQL Editor.",
        });
      }
      throw findError;
    }

    if (existing) {
      return res.status(409).json({
        status: "error",
        code: "EMAIL_EXISTS",
        message: "An administrator account with this email already exists. Please sign in.",
      });
    }

    const passwordHash = hashPassword(password);
    const now = new Date().toISOString();

    const { data: created, error: insertError } = await supabase
      .from("admin_users")
      .insert({
        full_name: fullName,
        email,
        password_hash: passwordHash,
        role: "Administrator",
        last_login_at: now,
      })
      .select("admin_id, full_name, email, role, created_at, last_login_at")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return res.status(409).json({
          status: "error",
          code: "EMAIL_EXISTS",
          message: "An administrator account with this email already exists. Please sign in.",
        });
      }
      throw insertError;
    }

    const user = formatPublicUser(created);
    const token = signToken({
      sub: user.admin_id,
      email: user.email,
      name: user.full_name,
      role: user.role,
    });

    await writeAuditLog("ADMIN_REGISTER", "admin_user", user.admin_id, user.full_name, {
      email: user.email,
    });

    res.status(201).json({
      status: "success",
      message: "Administrator account created successfully.",
      token,
      user,
    });
  } catch (err) {
    console.error("Register error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Could not create administrator account.",
    });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({
        status: "error",
        message: "Please enter both a valid email address and password.",
      });
    }

    const { data: admin, error: findError } = await supabase
      .from("admin_users")
      .select("admin_id, full_name, email, password_hash, role, created_at, last_login_at")
      .eq("email", email)
      .maybeSingle();

    if (findError) {
      if (isMissingTableError(findError)) {
        return res.status(503).json({
          status: "error",
          code: "AUTH_TABLE_MISSING",
          message:
            "The admin_users table has not been created in Supabase yet. Run the admin_users SQL from database/schema.sql in Supabase SQL Editor.",
        });
      }
      throw findError;
    }

    if (!admin) {
      return res.status(401).json({
        status: "error",
        code: "USER_NOT_FOUND",
        message: "No administrator account found for this email. Create an account to continue.",
      });
    }

    if (!verifyPassword(password, admin.password_hash)) {
      return res.status(401).json({
        status: "error",
        code: "INVALID_PASSWORD",
        message: "Incorrect password. Please try again.",
      });
    }

    const lastLoginAt = new Date().toISOString();
    await supabase
      .from("admin_users")
      .update({ last_login_at: lastLoginAt })
      .eq("admin_id", admin.admin_id);

    const user = formatPublicUser({ ...admin, last_login_at: lastLoginAt });
    const token = signToken({
      sub: user.admin_id,
      email: user.email,
      name: user.full_name,
      role: user.role,
    });

    await writeAuditLog("ADMIN_LOGIN", "admin_user", user.admin_id, user.full_name, {
      email: user.email,
    });

    res.json({
      status: "success",
      message: "Signed in successfully.",
      token,
      user,
    });
  } catch (err) {
    console.error("Login error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Could not sign in. Please try again.",
    });
  }
});

// Require valid Bearer token for all remaining /api/* routes
app.use("/api", requireAuth);

app.get("/api/auth/me", async (req, res) => {
  try {
    const { data: admin, error } = await supabase
      .from("admin_users")
      .select("admin_id, full_name, email, role, created_at, last_login_at")
      .eq("admin_id", req.user.sub)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        return res.status(503).json({
          status: "error",
          code: "AUTH_TABLE_MISSING",
          message: "The admin_users table is missing in Supabase.",
        });
      }
      throw error;
    }

    if (!admin) {
      return res.status(401).json({
        status: "error",
        message: "Account no longer exists. Please sign in again.",
      });
    }

    res.json({
      status: "success",
      user: formatPublicUser(admin),
    });
  } catch (err) {
    console.error("Auth me error:", err.message);
    res.status(500).json({ status: "error", message: "Could not verify session." });
  }
});

app.post("/api/auth/logout", async (req, res) => {
  await writeAuditLog("ADMIN_LOGOUT", "admin_user", req.user.sub, req.user.name || req.user.email, {
    email: req.user.email,
  });
  res.json({ status: "success", message: "Signed out." });
});

app.get("/api/dashboard/summary", async (req, res) => {
  try {
    const [core, auditRes] = await Promise.all([
      fetchCoreDatasets(),
      supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(8),
    ]);

    const { students, assessments, eligibility, rankings, preferences, programs, batches, allocations } = core;
    const programMap = new Map(programs.map((p) => [p.program_id, p.program_name]));
    const studentMap = new Map(students.map((s) => [s.student_id, s]));

    const eligibleCount = eligibility.filter((e) => e.is_eligible).length;
    const notEligibleCount = eligibility.filter((e) => !e.is_eligible).length;
    const notEvaluatedCount = Math.max(0, students.length - eligibility.length);

    const allocationStats = { total: allocations.length, proposed: 0, approved: 0, rejected: 0 };
    const batchUsed = new Map();
    const programAlloc = new Map();
    for (const a of allocations) {
      const status = a.allocation_status || "proposed";
      if (allocationStats[status] !== undefined) allocationStats[status] += 1;
      if (status !== "rejected") {
        batchUsed.set(a.batch_id, (batchUsed.get(a.batch_id) || 0) + 1);
        programAlloc.set(a.program_id, (programAlloc.get(a.program_id) || 0) + 1);
      }
    }

    const totalCapacity = batches.reduce((sum, b) => sum + Number(b.capacity || 0), 0);
    const totalSeatsUsed = [...batchUsed.values()].reduce((sum, n) => sum + n, 0);

    const batchSummary = batches.map((b) => {
      const used = batchUsed.get(b.batch_id) || 0;
      const capacity = Number(b.capacity || 0);
      return {
        batch_id: b.batch_id,
        batch_name: b.batch_name,
        program_id: b.program_id,
        program_name: programMap.get(b.program_id) || b.program_id,
        capacity,
        allocated: used,
        remaining: Math.max(0, capacity - used),
      };
    });

    const demandByProgram = new Map();
    for (const pref of preferences) {
      if (Number(pref.preference_rank) === 1) {
        demandByProgram.set(pref.program_id, (demandByProgram.get(pref.program_id) || 0) + 1);
      }
    }

    const programSummary = programs.map((p) => {
      const capacity = batches
        .filter((b) => b.program_id === p.program_id)
        .reduce((s, b) => s + Number(b.capacity || 0), 0);
      return {
        program_id: p.program_id,
        program_name: p.program_name,
        first_choice_demand: demandByProgram.get(p.program_id) || 0,
        allocated: programAlloc.get(p.program_id) || 0,
        capacity,
      };
    });

    const departmentCountsMap = new Map();
    for (const s of students) {
      const dept = s.department || "Unknown";
      departmentCountsMap.set(dept, (departmentCountsMap.get(dept) || 0) + 1);
    }
    const departmentBreakdown = [...departmentCountsMap.entries()]
      .map(([department, count]) => ({ department, count }))
      .sort((a, b) => b.count - a.count);

    const topRanked = rankings.slice(0, 5).map((r) => {
      const s = studentMap.get(r.student_id) || {};
      return {
        rank_position: r.rank_position,
        student_id: r.student_id,
        name: s.name || r.student_id,
        department: s.department || "-",
        cgpa: s.cgpa ?? null,
        total_score: r.total_score,
      };
    });

    const avgCgpa = students.length
      ? Number((students.reduce((sum, s) => sum + Number(s.cgpa || 0), 0) / students.length).toFixed(2))
      : 0;
    const avgCoding = assessments.length
      ? Number((assessments.reduce((sum, a) => sum + Number(a.coding_score || 0), 0) / assessments.length).toFixed(1))
      : 0;

    res.json({
      status: "success",
      kpis: {
        totalStudents: students.length,
        eligibleStudents: eligibleCount,
        notEligibleStudents: notEligibleCount,
        notEvaluatedStudents: notEvaluatedCount,
        eligibilityRate: eligibility.length
          ? Number(((eligibleCount / eligibility.length) * 100).toFixed(1))
          : 0,
        rankedStudents: rankings.length,
        allocations: allocationStats,
        totalCapacity,
        totalSeatsUsed,
        remainingSeats: Math.max(0, totalCapacity - totalSeatsUsed),
        avgCgpa,
        avgCoding,
      },
      batches: batchSummary,
      programs: programSummary,
      departments: departmentBreakdown,
      topRanked,
      recentLogs: auditRes.error ? [] : auditRes.data || [],
    });
  } catch (err) {
    console.error("Dashboard summary error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Could not load dashboard summary",
    });
  }
});

// ---------------------------------------------------------------------------
// Students & Assessments Routes
// ---------------------------------------------------------------------------
app.get("/api/students", async (req, res) => {
  try {
    const { students, assessments, eligibility, rankings, preferences, programs, allocations } =
      await fetchCoreDatasets();

    const assessmentMap = new Map(assessments.map((a) => [a.student_id, a]));
    const eligMap = new Map(eligibility.map((e) => [e.student_id, e]));
    const rankMap = new Map(rankings.map((r) => [r.student_id, r]));
    const programMap = new Map(programs.map((p) => [p.program_id, p.program_name]));
    const allocMap = new Map(allocations.map((a) => [a.student_id, a]));
    const prefMap = new Map();
    for (const p of preferences) {
      if (!prefMap.has(p.student_id)) {
        prefMap.set(p.student_id, {
          program_id: p.program_id,
          program_name: programMap.get(p.program_id) || p.program_id,
        });
      }
    }

    const search = normalizeSearch(req.query.search);
    const deptFilter = String(req.query.department || "").trim();
    const yearFilter = String(req.query.year || "").trim();
    const internshipFilter = String(req.query.internship || "").trim().toLowerCase();
    const eligFilter = String(req.query.eligibility || "").trim().toLowerCase();

    let enriched = students.map((s) => {
      const a = assessmentMap.get(s.student_id) || {};
      const e = eligMap.get(s.student_id) || null;
      const r = rankMap.get(s.student_id) || null;
      const pref = prefMap.get(s.student_id) || null;
      const al = allocMap.get(s.student_id) || null;
      return {
        ...s,
        coding_score: a.coding_score ?? null,
        dsa_score: a.dsa_score ?? null,
        aptitude_score: a.aptitude_score ?? null,
        is_eligible: e ? e.is_eligible : null,
        eligibility_score: e ? e.eligibility_score : null,
        eligibility_reason: e ? e.reason : null,
        rank_position: r ? r.rank_position : null,
        total_score: r ? r.total_score : null,
        preferred_program_id: pref ? pref.program_id : null,
        preferred_domain: pref ? pref.program_name : null,
        allocation_status: al ? al.allocation_status : "unallocated",
        allocated_program: al ? programMap.get(al.program_id) || al.program_id : null,
      };
    });

    if (search) {
      enriched = enriched.filter(
        (s) =>
          normalizeSearch(s.student_id).includes(search) ||
          normalizeSearch(s.name).includes(search) ||
          normalizeSearch(s.department).includes(search) ||
          normalizeSearch(s.preferred_domain).includes(search)
      );
    }
    if (deptFilter && deptFilter !== "All") {
      enriched = enriched.filter((s) => s.department === deptFilter);
    }
    if (yearFilter && yearFilter !== "All") {
      enriched = enriched.filter((s) => String(s.year) === yearFilter);
    }
    if (internshipFilter === "yes") {
      enriched = enriched.filter((s) => isInternshipYes(s.internship_experience));
    } else if (internshipFilter === "no") {
      enriched = enriched.filter((s) => !isInternshipYes(s.internship_experience));
    }
    if (eligFilter === "eligible") {
      enriched = enriched.filter((s) => s.is_eligible === true);
    } else if (eligFilter === "not_eligible") {
      enriched = enriched.filter((s) => s.is_eligible === false);
    } else if (eligFilter === "pending") {
      enriched = enriched.filter((s) => s.is_eligible === null);
    }

    const sortBy = String(req.query.sortBy || "student_id");
    const sortDir = req.query.sortDir === "desc" ? -1 : 1;
    enriched.sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * sortDir;
      return String(av).localeCompare(String(bv)) * sortDir;
    });

    const paged = paginate(enriched, req);
    res.json({
      status: "success",
      count: paged.rows.length,
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
      students: paged.rows,
    });
  } catch (err) {
    console.error("Server error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Could not fetch students from Supabase",
    });
  }
});

app.get("/api/students/count", async (req, res) => {
  try {
    const { count, error } = await supabase
      .from("students")
      .select("*", { count: "exact", head: true });

    if (error) throw error;

    res.json({
      status: "success",
      totalStudents: count,
    });
  } catch (error) {
    console.error("Student count error:", error.message);
    res.status(500).json({
      status: "error",
      message: "Failed to count students",
    });
  }
});

app.get("/api/students/:id", async (req, res) => {
  try {
    const studentId = String(req.params.id || "").trim();
    const [studentRes, assessmentRes, eligRes, rankRes, prefRes, programsRes, allocRes] =
      await Promise.all([
        supabase.from("students").select("*").eq("student_id", studentId).maybeSingle(),
        supabase.from("assesments").select("student_id, coding_score, dsa_score, aptitude_score").eq("student_id", studentId).maybeSingle(),
        supabase.from("eligibility_results").select("*").eq("student_id", studentId).maybeSingle(),
        supabase.from("rankings").select("*").eq("student_id", studentId).maybeSingle(),
        supabase.from("preferences").select("student_id, program_id, preference_rank").eq("student_id", studentId).order("preference_rank", { ascending: true }),
        supabase.from("programs").select("*").order("program_id", { ascending: true }),
        supabase
          .from("allocations")
          .select("allocation_id, student_id, program_id, batch_id, allocation_status, allocated_at, programs(program_name), batches(batch_name, capacity)")
          .eq("student_id", studentId)
          .maybeSingle(),
      ]);

    if (studentRes.error) throw studentRes.error;
    if (!studentRes.data) {
      return res.status(404).json({ status: "error", message: "Student not found" });
    }

    const programs = programsRes.data?.length ? programsRes.data : DEFAULT_PROGRAMS;
    const programMap = new Map(programs.map((p) => [p.program_id, p.program_name]));
    const prefs = (prefRes.data || []).map((p) => ({
      ...p,
      program_name: programMap.get(p.program_id) || p.program_id,
    }));

    const ai = await getStudentRecommendation(
      studentRes.data,
      assessmentRes.data,
      prefs.map((p) => p.program_id),
      programs
    );

    let approval = null;
    if (allocRes.data?.allocation_id) {
      const { data: approvalData } = await supabase
        .from("approvals")
        .select("*")
        .eq("allocation_id", allocRes.data.allocation_id)
        .order("approval_id", { ascending: false })
        .limit(1)
        .maybeSingle();
      approval = approvalData || null;
    }

    res.json({
      status: "success",
      student: studentRes.data,
      assessment: assessmentRes.data || null,
      eligibility: eligRes.data || null,
      ranking: rankRes.data || null,
      preferences: prefs,
      allocation: allocRes.data || null,
      approval,
      aiRecommendation: ai.recommendation,
      aiEngine: ai.engine,
    });
  } catch (err) {
    console.error("Student detail error:", err.message);
    res.status(500).json({ status: "error", message: "Could not load student details" });
  }
});

app.get("/api/assessments", async (req, res) => {
  try {
    const limit = Math.min(1000, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const { data, error } = await supabase
      .from("assesments")
      .select("student_id, coding_score, dsa_score, aptitude_score")
      .order("student_id", { ascending: true })
      .limit(limit);

    if (error) {
      console.error("Supabase error:", error.message);
      return res.status(500).json({
        status: "error",
        message: "Could not fetch assessments",
      });
    }

    res.json({
      status: "success",
      count: data.length,
      assessments: data,
    });
  } catch (err) {
    console.error("Server error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Internal server error",
    });
  }
});

// ---------------------------------------------------------------------------
// Eligibility Routes
// ---------------------------------------------------------------------------
app.get("/api/eligibility/count", async (req, res) => {
  try {
    const { count, error } = await supabase
      .from("eligibility_results")
      .select("*", { count: "exact", head: true })
      .eq("is_eligible", true);

    if (error) throw error;

    res.json({
      status: "success",
      eligibleStudents: count,
    });
  } catch (error) {
    console.error("Eligibility count error:", error.message);
    res.status(500).json({
      status: "error",
      message: "Failed to count eligible students",
    });
  }
});

app.get("/api/eligibility", async (req, res) => {
  try {
    const { students, assessments, eligibility } = await fetchCoreDatasets();
    const studentMap = new Map(students.map((s) => [s.student_id, s]));
    const assessmentMap = new Map(assessments.map((a) => [a.student_id, a]));

    const statusFilter = String(req.query.status || "all").toLowerCase();
    const deptFilter = String(req.query.department || "").trim();
    const search = normalizeSearch(req.query.search);

    const summary = {
      totalStudents: students.length,
      evaluated: eligibility.length,
      eligible: eligibility.filter((e) => e.is_eligible).length,
      notEligible: eligibility.filter((e) => !e.is_eligible).length,
      passRate: eligibility.length
        ? Number(((eligibility.filter((e) => e.is_eligible).length / eligibility.length) * 100).toFixed(1))
        : 0,
    };

    let rows = eligibility.map((e) => {
      const s = studentMap.get(e.student_id) || {};
      const a = assessmentMap.get(e.student_id) || {};
      return {
        student_id: e.student_id,
        name: s.name || e.student_id,
        department: s.department || "-",
        year: s.year ?? null,
        cgpa: s.cgpa ?? null,
        attendance: s.attendance ?? null,
        coding_score: a.coding_score ?? null,
        dsa_score: a.dsa_score ?? null,
        aptitude_score: a.aptitude_score ?? null,
        eligibility_score: e.eligibility_score,
        is_eligible: e.is_eligible,
        reason: e.reason,
      };
    });

    if (statusFilter === "eligible") rows = rows.filter((r) => r.is_eligible === true);
    else if (statusFilter === "not_eligible") rows = rows.filter((r) => r.is_eligible === false);

    if (deptFilter && deptFilter !== "All") rows = rows.filter((r) => r.department === deptFilter);
    if (search) {
      rows = rows.filter(
        (r) =>
          normalizeSearch(r.student_id).includes(search) ||
          normalizeSearch(r.name).includes(search) ||
          normalizeSearch(r.department).includes(search) ||
          normalizeSearch(r.reason).includes(search)
      );
    }

    rows.sort((a, b) => a.student_id.localeCompare(b.student_id));
    const paged = paginate(rows, req);

    res.json({
      status: "success",
      summary,
      count: paged.rows.length,
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
      results: paged.rows,
    });
  } catch (err) {
    console.error("Eligibility fetch error:", err.message);
    res.status(500).json({ status: "error", message: "Could not fetch eligibility results" });
  }
});

app.post("/api/eligibility/evaluate", async (req, res) => {
  try {
    const body = req.body || {};
    const minCgpa = body.min_cgpa !== undefined ? Number(body.min_cgpa) : 7.0;
    const minAttendance = body.min_attendance !== undefined ? Number(body.min_attendance) : 75;
    const minAvgScore = body.min_avg_score !== undefined ? Number(body.min_avg_score) : 50;
    const performedBy = body.performed_by || req.user?.name || req.user?.email || "Administrator";

    if (
      !Number.isFinite(minCgpa) || minCgpa < 0 || minCgpa > 10 ||
      !Number.isFinite(minAttendance) || minAttendance < 0 || minAttendance > 100 ||
      !Number.isFinite(minAvgScore) || minAvgScore < 0 || minAvgScore > 100
    ) {
      return res.status(400).json({
        status: "error",
        message: "Invalid thresholds: CGPA (0-10), Attendance (0-100), Average Score (0-100).",
      });
    }

    // 1. Fetch student details
    const { data: students, error: studentError } = await supabase
      .from("students")
      .select("student_id, cgpa, attendance");

    if (studentError) {
      console.error("Student query error:", studentError.message);
      return res.status(500).json({
        status: "error",
        message: "Could not fetch student details",
      });
    }

    // 2. Fetch assessment scores
    const { data: assessments, error: assessmentError } = await supabase
      .from("assesments")
      .select("student_id, coding_score, dsa_score, aptitude_score");

    if (assessmentError) {
      console.error("Assessment query error:", assessmentError.message);
      return res.status(500).json({
        status: "error",
        message: "Could not fetch assessment scores",
      });
    }

    // 3. Evaluate each student
    const assessmentMap = new Map(
      assessments.map((assessment) => [assessment.student_id, assessment])
    );

    const results = students.map((student) => {
      const assessment = assessmentMap.get(student.student_id);
      const reasons = [];

      const cgpaPass = student.cgpa !== null && Number(student.cgpa) >= minCgpa;
      const attendancePass = student.attendance !== null && Number(student.attendance) >= minAttendance;

      const hasScores =
        assessment &&
        assessment.coding_score !== null &&
        assessment.dsa_score !== null &&
        assessment.aptitude_score !== null;

      let averageScore = null;
      if (hasScores) {
        averageScore =
          (Number(assessment.coding_score) +
            Number(assessment.dsa_score) +
            Number(assessment.aptitude_score)) /
          3;
      }

      const scorePass = averageScore !== null && averageScore >= minAvgScore;

      if (!cgpaPass) reasons.push(`CGPA is below ${minCgpa} or missing`);
      if (!attendancePass) reasons.push(`Attendance is below ${minAttendance}% or missing`);
      if (!hasScores) reasons.push("Assessment scores are missing");
      else if (!scorePass) reasons.push(`Average assessment score is below ${minAvgScore}`);

      const isEligible = cgpaPass && attendancePass && scorePass;
      if (isEligible) reasons.push("All eligibility criteria passed");

      return {
        student_id: student.student_id,
        is_eligible: isEligible,
        eligibility_score: averageScore === null ? null : Number(averageScore.toFixed(2)),
        reason: reasons.join("; "),
      };
    });

    // 4. Save or update results in Supabase
    const { error: saveError } = await supabase
      .from("eligibility_results")
      .upsert(results, { onConflict: "student_id" });

    if (saveError) {
      console.error("Save error:", saveError.message);
      return res.status(500).json({
        status: "error",
        message: "Could not save eligibility results",
      });
    }

    const eligibleCount = results.filter((result) => result.is_eligible).length;
    await writeAuditLog("EVALUATE_ELIGIBILITY", "eligibility", "batch", performedBy, {
      total_evaluated: results.length,
      eligible: eligibleCount,
      not_eligible: results.length - eligibleCount,
      thresholds: { min_cgpa: minCgpa, min_attendance: minAttendance, min_avg_score: minAvgScore },
    });

    res.json({
      status: "success",
      total_evaluated: results.length,
      eligible: eligibleCount,
      not_eligible: results.length - eligibleCount,
      thresholds: { min_cgpa: minCgpa, min_attendance: minAttendance, min_avg_score: minAvgScore },
      results,
    });
  } catch (err) {
    console.error("Eligibility error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Eligibility evaluation failed",
    });
  }
});

// ---------------------------------------------------------------------------
// Rankings Routes
// ---------------------------------------------------------------------------
app.get("/api/rankings", async (req, res) => {
  try {
    const { students, assessments, rankings, preferences, programs } = await fetchCoreDatasets();
    const studentMap = new Map(students.map((s) => [s.student_id, s]));
    const assessmentMap = new Map(assessments.map((a) => [a.student_id, a]));
    const programMap = new Map(programs.map((p) => [p.program_id, p.program_name]));
    const prefMap = new Map();
    for (const pref of preferences) {
      if (!prefMap.has(pref.student_id)) {
        prefMap.set(pref.student_id, programMap.get(pref.program_id) || pref.program_id);
      }
    }

    const deptFilter = String(req.query.department || "").trim();
    const search = normalizeSearch(req.query.search);

    let rows = rankings.map((r) => {
      const s = studentMap.get(r.student_id) || {};
      const a = assessmentMap.get(r.student_id) || {};
      return {
        rank_position: r.rank_position,
        student_id: r.student_id,
        name: s.name || r.student_id,
        department: s.department || "-",
        year: s.year ?? null,
        cgpa: s.cgpa ?? null,
        coding_score: a.coding_score ?? null,
        dsa_score: a.dsa_score ?? null,
        aptitude_score: a.aptitude_score ?? null,
        preferred_domain: prefMap.get(r.student_id) || null,
        total_score: r.total_score,
        ranked_at: r.ranked_at,
      };
    });

    const summary = {
      rankedCount: rankings.length,
      highestScore: rankings.length ? rankings[0].total_score : 0,
      averageScore: rankings.length
        ? Number((rankings.reduce((s, r) => s + Number(r.total_score || 0), 0) / rankings.length).toFixed(2))
        : 0,
      lastRankedAt: rankings.length ? rankings[0].ranked_at : null,
    };

    if (deptFilter && deptFilter !== "All") rows = rows.filter((r) => r.department === deptFilter);
    if (search) {
      rows = rows.filter(
        (r) =>
          normalizeSearch(r.student_id).includes(search) ||
          normalizeSearch(r.name).includes(search) ||
          normalizeSearch(r.department).includes(search) ||
          normalizeSearch(r.preferred_domain).includes(search)
      );
    }

    const paged = paginate(rows, req);
    res.json({
      status: "success",
      summary,
      count: paged.rows.length,
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
      rankings: paged.rows,
    });
  } catch (err) {
    console.error("Rankings fetch error:", err.message);
    res.status(500).json({ status: "error", message: "Could not fetch rankings" });
  }
});

app.post("/api/rankings/generate", async (req, res) => {
  try {
    const body = req.body || {};
    const weights = {
      coding: Number(body.weights?.coding ?? 0.4),
      dsa: Number(body.weights?.dsa ?? 0.3),
      aptitude: Number(body.weights?.aptitude ?? 0.2),
      cgpa: Number(body.weights?.cgpa ?? 0.1),
    };
    const weightSum = weights.coding + weights.dsa + weights.aptitude + weights.cgpa;
    if (Math.abs(weightSum - 1) > 0.01 || Object.values(weights).some((w) => !Number.isFinite(w) || w < 0)) {
      return res.status(400).json({
        status: "error",
        message: "Ranking weights must be non-negative and sum to 1.0 (100%).",
      });
    }
    const performedBy = body.performed_by || req.user?.name || req.user?.email || "Administrator";

    // 1. Get eligible students
    const { data: eligibleStudents, error: eligibilityError } = await supabase
      .from("eligibility_results")
      .select("student_id")
      .eq("is_eligible", true);

    if (eligibilityError) throw eligibilityError;

    if (!eligibleStudents.length) {
      return res.json({
        status: "success",
        message: "No eligible students to rank. Run eligibility evaluation first.",
        ranked_count: 0,
      });
    }

    // 2. Get assessment scores & CGPA
    const [assessmentsRes, studentsRes] = await Promise.all([
      supabase.from("assesments").select("student_id, coding_score, dsa_score, aptitude_score"),
      supabase.from("students").select("student_id, cgpa"),
    ]);

    if (assessmentsRes.error) throw assessmentsRes.error;
    if (studentsRes.error) throw studentsRes.error;

    const assessmentMap = new Map(assessmentsRes.data.map((a) => [a.student_id, a]));
    const studentMap = new Map(studentsRes.data.map((s) => [s.student_id, s]));

    const ranked = [];
    for (const item of eligibleStudents) {
      const a = assessmentMap.get(item.student_id);
      const s = studentMap.get(item.student_id);

      if (
        !a || !s ||
        a.coding_score == null ||
        a.dsa_score == null ||
        a.aptitude_score == null ||
        s.cgpa == null
      ) {
        continue;
      }

      const totalScore =
        Number(a.coding_score) * weights.coding +
        Number(a.dsa_score) * weights.dsa +
        Number(a.aptitude_score) * weights.aptitude +
        Number(s.cgpa) * 10 * weights.cgpa;

      ranked.push({
        student_id: item.student_id,
        total_score: Number(totalScore.toFixed(2)),
      });
    }

    ranked.sort(
      (a, b) => b.total_score - a.total_score || a.student_id.localeCompare(b.student_id)
    );

    const rankedAt = new Date().toISOString();
    const rows = ranked.map((student, index) => ({
      student_id: student.student_id,
      total_score: student.total_score,
      rank_position: index + 1,
      ranked_at: rankedAt,
    }));

    const { error: deleteError } = await supabase.from("rankings").delete().neq("student_id", "");
    if (deleteError) throw deleteError;

    if (rows.length) {
      const { error: insertError } = await supabase.from("rankings").insert(rows);
      if (insertError) throw insertError;
    }

    await writeAuditLog("GENERATE_RANKINGS", "rankings", "batch", performedBy, {
      eligible_students: eligibleStudents.length,
      ranked_count: rows.length,
      weights,
    });

    res.json({
      status: "success",
      eligible_students: eligibleStudents.length,
      ranked_count: rows.length,
      skipped_missing_data: eligibleStudents.length - rows.length,
      weights,
      top_students: rows.slice(0, 10),
    });
  } catch (err) {
    console.error("Ranking error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Ranking generation failed",
    });
  }
});

// ---------------------------------------------------------------------------
// Programs & Batches Routes
// ---------------------------------------------------------------------------
app.get("/api/programs", async (req, res) => {
  try {
    const { programs, batches, preferences, allocations } = await fetchCoreDatasets();
    const demandMap = new Map();
    for (const p of preferences) {
      if (Number(p.preference_rank) === 1) {
        demandMap.set(p.program_id, (demandMap.get(p.program_id) || 0) + 1);
      }
    }
    const batchUsedMap = new Map();
    for (const al of allocations) {
      if (al.allocation_status !== "rejected") {
        batchUsedMap.set(al.batch_id, (batchUsedMap.get(al.batch_id) || 0) + 1);
      }
    }

    const enriched = programs.map((prog) => {
      const progBatches = batches
        .filter((b) => b.program_id === prog.program_id)
        .map((b) => {
          const used = batchUsedMap.get(b.batch_id) || 0;
          const capacity = Number(b.capacity || 0);
          return {
            ...b,
            capacity,
            allocated: used,
            remaining: Math.max(0, capacity - used),
          };
        });
      const capacity = progBatches.reduce((s, b) => s + b.capacity, 0);
      const allocated = progBatches.reduce((s, b) => s + b.allocated, 0);
      return {
        ...prog,
        first_choice_demand: demandMap.get(prog.program_id) || 0,
        capacity,
        allocated,
        remaining: Math.max(0, capacity - allocated),
        batches: progBatches,
      };
    });

    res.json({ status: "success", count: enriched.length, programs: enriched });
  } catch (err) {
    console.error("Programs fetch error:", err.message);
    res.status(500).json({ status: "error", message: "Could not fetch programs" });
  }
});

app.get("/api/batches", async (req, res) => {
  try {
    const { programs, batches, allocations } = await fetchCoreDatasets();
    const programMap = new Map(programs.map((p) => [p.program_id, p.program_name]));
    const batchCounts = new Map();
    for (const al of allocations) {
      if (!batchCounts.has(al.batch_id)) {
        batchCounts.set(al.batch_id, { proposed: 0, approved: 0, rejected: 0 });
      }
      const c = batchCounts.get(al.batch_id);
      if (c[al.allocation_status] !== undefined) c[al.allocation_status] += 1;
    }

    const rows = batches.map((b) => {
      const c = batchCounts.get(b.batch_id) || { proposed: 0, approved: 0, rejected: 0 };
      const capacity = Number(b.capacity || 0);
      const occupied = c.proposed + c.approved;
      return {
        ...b,
        program_name: programMap.get(b.program_id) || b.program_id,
        capacity,
        proposed: c.proposed,
        approved: c.approved,
        rejected: c.rejected,
        allocated: occupied,
        remaining: Math.max(0, capacity - occupied),
      };
    });

    res.json({ status: "success", count: rows.length, batches: rows });
  } catch (err) {
    console.error("Batches fetch error:", err.message);
    res.status(500).json({ status: "error", message: "Could not fetch batches" });
  }
});

// ---------------------------------------------------------------------------
// Allocations & Approvals Routes
// ---------------------------------------------------------------------------
app.post("/api/allocations/generate", async (req, res) => {
  try {
    const performedBy = req.body?.performed_by || req.user?.name || req.user?.email || "Administrator";

    const [rankingRes, preferenceRes, batchRes, eligibilityRes] = await Promise.all([
      supabase
        .from("rankings")
        .select("student_id, rank_position, students!inner(student_id)")
        .order("rank_position", { ascending: true }),
      supabase
        .from("preferences")
        .select("student_id, program_id, preference_rank")
        .order("preference_rank", { ascending: true }),
      supabase.from("batches").select("batch_id, program_id, batch_name, capacity").order("batch_id", { ascending: true }),
      supabase.from("eligibility_results").select("student_id, is_eligible").eq("is_eligible", true),
    ]);

    if (rankingRes.error) throw rankingRes.error;
    if (preferenceRes.error) throw preferenceRes.error;
    if (batchRes.error) throw batchRes.error;
    if (eligibilityRes.error) throw eligibilityRes.error;

    const rankedStudents = rankingRes.data || [];
    const preferences = preferenceRes.data || [];
    const batches = batchRes.data || [];
    const eligibleIds = new Set((eligibilityRes.data || []).map((item) => item.student_id));

    const preferenceMap = new Map();
    for (const pref of preferences) {
      if (!preferenceMap.has(pref.student_id)) preferenceMap.set(pref.student_id, []);
      preferenceMap.get(pref.student_id).push(pref);
    }

    const capacityLeft = new Map(batches.map((batch) => [batch.batch_id, Number(batch.capacity)]));
    const proposed = [];
    const unallocated = [];

    for (const student of rankedStudents) {
      if (!eligibleIds.has(student.student_id)) continue;
      const choices = preferenceMap.get(student.student_id) || [];
      let allocated = false;

      for (const choice of choices) {
        const availableBatch = batches.find(
          (batch) =>
            batch.program_id === choice.program_id &&
            capacityLeft.get(batch.batch_id) > 0
        );
        if (!availableBatch) continue;

        proposed.push({
          student_id: student.student_id,
          program_id: choice.program_id,
          batch_id: availableBatch.batch_id,
          allocation_status: "proposed",
        });
        capacityLeft.set(availableBatch.batch_id, capacityLeft.get(availableBatch.batch_id) - 1);
        allocated = true;
        break;
      }

      if (!allocated) {
        unallocated.push({
          student_id: student.student_id,
          rank_position: student.rank_position,
          reason:
            choices.length === 0
              ? "No preferences recorded"
              : "All preferred program batches are full",
        });
      }
    }

    const { count: existingCount, error: existingError } = await supabase
      .from("allocations")
      .select("allocation_id", { count: "exact", head: true });

    if (existingError) throw existingError;

    if (existingCount > 0) {
      return res.status(409).json({
        status: "error",
        message: "Allocations already exist. Clear proposed allocations or review them before regenerating.",
        existing_allocations: existingCount,
      });
    }

    if (proposed.length > 0) {
      const { error: insertError } = await supabase.from("allocations").insert(proposed);
      if (insertError) throw insertError;
    }

    await writeAuditLog("GENERATE_ALLOCATIONS", "allocations", "batch", performedBy, {
      eligible_students_processed: rankedStudents.filter((s) => eligibleIds.has(s.student_id)).length,
      proposed_allocations: proposed.length,
      unallocated_count: unallocated.length,
    });

    res.json({
      status: "success",
      eligible_students_processed: rankedStudents.filter((student) =>
        eligibleIds.has(student.student_id)
      ).length,
      proposed_allocations: proposed.length,
      unallocated_count: unallocated.length,
      remaining_capacity: Object.fromEntries(capacityLeft),
      unallocated_students: unallocated.slice(0, 50),
    });
  } catch (err) {
    console.error("Allocation error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Allocation generation failed",
    });
  }
});

app.delete("/api/admin/allocations/proposed", async (req, res) => {
  try {
    const performedBy =
      req.body?.performed_by || req.query.performed_by || req.user?.name || req.user?.email || "Administrator";
    const { data: deleted, error } = await supabase
      .from("allocations")
      .delete()
      .eq("allocation_status", "proposed")
      .select("allocation_id");

    if (error) throw error;

    await writeAuditLog("CLEAR_PROPOSED_ALLOCATIONS", "allocations", "proposed", performedBy, {
      deleted_count: (deleted || []).length,
    });

    res.json({
      status: "success",
      deleted_count: (deleted || []).length,
      message: `Cleared ${(deleted || []).length} proposed allocation(s).`,
    });
  } catch (err) {
    console.error("Clear proposed allocations error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Could not clear proposed allocations",
    });
  }
});

app.get("/api/admin/allocations", async (req, res) => {
  try {
    const [allocRes, studentsRes, rankingsRes] = await Promise.all([
      supabase
        .from("allocations")
        .select(`
          allocation_id,
          student_id,
          program_id,
          batch_id,
          allocation_status,
          allocated_at,
          programs ( program_name ),
          batches ( batch_name, capacity )
        `)
        .order("allocation_id", { ascending: true }),
      supabase.from("students").select("student_id, name, department, year, cgpa"),
      supabase.from("rankings").select("student_id, rank_position, total_score"),
    ]);

    if (allocRes.error) {
      console.error("Allocation query error:", allocRes.error.message);
      return res.status(500).json({ status: "error", message: "Could not fetch allocations" });
    }

    const studentMap = new Map((studentsRes.data || []).map((s) => [s.student_id, s]));
    const rankMap = new Map((rankingsRes.data || []).map((r) => [r.student_id, r]));

    const statusFilter = String(req.query.status || "all").toLowerCase();
    const programFilter = String(req.query.program_id || "").trim();
    const search = normalizeSearch(req.query.search);

    let rows = (allocRes.data || []).map((a) => {
      const s = studentMap.get(a.student_id) || {};
      const r = rankMap.get(a.student_id) || {};
      return {
        ...a,
        student_name: s.name || a.student_id,
        department: s.department || "-",
        year: s.year ?? null,
        cgpa: s.cgpa ?? null,
        rank_position: r.rank_position ?? null,
        total_score: r.total_score ?? null,
      };
    });

    const summary = {
      total: rows.length,
      proposed: rows.filter((r) => r.allocation_status === "proposed").length,
      approved: rows.filter((r) => r.allocation_status === "approved").length,
      rejected: rows.filter((r) => r.allocation_status === "rejected").length,
    };

    if (statusFilter !== "all") {
      rows = rows.filter((r) => r.allocation_status === statusFilter);
    }
    if (programFilter && programFilter !== "All") {
      rows = rows.filter((r) => r.program_id === programFilter);
    }
    if (search) {
      rows = rows.filter(
        (r) =>
          normalizeSearch(r.student_id).includes(search) ||
          normalizeSearch(r.student_name).includes(search) ||
          normalizeSearch(r.department).includes(search) ||
          normalizeSearch(r.programs?.program_name).includes(search) ||
          normalizeSearch(r.batches?.batch_name).includes(search)
      );
    }

    rows.sort((a, b) => (a.rank_position ?? 99999) - (b.rank_position ?? 99999) || a.allocation_id - b.allocation_id);

    res.json({
      status: "success",
      summary,
      count: rows.length,
      allocations: rows,
    });
  } catch (err) {
    console.error("Admin API error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Could not retrieve allocations",
    });
  }
});

app.post("/api/admin/allocations/:id/decision", async (req, res) => {
  try {
    const allocationId = Number(req.params.id);
    const { decision, remarks } = req.body || {};
    const reviewed_by = req.body?.reviewed_by || req.user?.name || req.user?.email || "Administrator";

    if (!Number.isInteger(allocationId) || allocationId <= 0) {
      return res.status(400).json({ status: "error", message: "Invalid allocation ID" });
    }
    if (!["approved", "rejected"].includes(decision)) {
      return res.status(400).json({ status: "error", message: "Decision must be approved or rejected" });
    }
    if (!reviewed_by || !reviewed_by.trim()) {
      return res.status(400).json({ status: "error", message: "reviewed_by is required" });
    }

    const { data: allocation, error: findError } = await supabase
      .from("allocations")
      .select("allocation_id, student_id, allocation_status")
      .eq("allocation_id", allocationId)
      .maybeSingle();

    if (findError) throw findError;
    if (!allocation) {
      return res.status(404).json({ status: "error", message: "Allocation not found" });
    }
    if (allocation.allocation_status !== "proposed") {
      return res.status(409).json({ status: "error", message: "Only proposed allocations can be reviewed" });
    }

    const { data: approval, error: approvalError } = await supabase
      .from("approvals")
      .insert({
        allocation_id: allocationId,
        decision,
        reviewed_by: reviewed_by.trim(),
        remarks: remarks || null,
      })
      .select()
      .single();

    if (approvalError) throw approvalError;

    const { data: updated, error: updateError } = await supabase
      .from("allocations")
      .update({ allocation_status: decision })
      .eq("allocation_id", allocationId)
      .eq("allocation_status", "proposed")
      .select()
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updated) {
      return res.status(409).json({ status: "error", message: "Allocation was already reviewed" });
    }

    await writeAuditLog(decision.toUpperCase(), "allocation", allocationId, reviewed_by, {
      student_id: allocation.student_id,
      decision,
      remarks: remarks || null,
    });

    res.json({
      status: "success",
      message: `Allocation ${decision} successfully`,
      approval,
      allocation: updated,
    });
  } catch (err) {
    console.error("Approval error:", err.message);
    res.status(500).json({
      status: "error",
      message: "Could not process approval decision",
    });
  }
});

app.post("/api/admin/allocations/bulk-decision", async (req, res) => {
  try {
    const { allocation_ids, approve_all_proposed, decision, remarks } = req.body || {};
    const reviewed_by = req.body?.reviewed_by || req.user?.name || req.user?.email || "Administrator";
    if (!["approved", "rejected"].includes(decision)) {
      return res.status(400).json({ status: "error", message: "Decision must be approved or rejected" });
    }
    if (!reviewed_by || !String(reviewed_by).trim()) {
      return res.status(400).json({ status: "error", message: "reviewed_by is required" });
    }

    let query = supabase
      .from("allocations")
      .select("allocation_id, student_id, allocation_status")
      .eq("allocation_status", "proposed");

    if (!approve_all_proposed) {
      if (!Array.isArray(allocation_ids) || allocation_ids.length === 0) {
        return res.status(400).json({ status: "error", message: "Provide allocation_ids or set approve_all_proposed=true" });
      }
      const validIds = allocation_ids.map(Number).filter((id) => Number.isInteger(id) && id > 0);
      if (!validIds.length) {
        return res.status(400).json({ status: "error", message: "No valid allocation IDs provided" });
      }
      query = query.in("allocation_id", validIds);
    }

    const { data: targets, error: findErr } = await query;
    if (findErr) throw findErr;

    if (!targets || targets.length === 0) {
      return res.status(404).json({ status: "error", message: "No matching proposed allocations found" });
    }

    const ids = targets.map((t) => t.allocation_id);
    const reviewer = String(reviewed_by).trim();

    const approvalRows = ids.map((id) => ({
      allocation_id: id,
      decision,
      reviewed_by: reviewer,
      remarks: remarks || `Bulk ${decision}`,
    }));

    const { error: apprErr } = await supabase.from("approvals").insert(approvalRows);
    if (apprErr) throw apprErr;

    const { error: updErr } = await supabase
      .from("allocations")
      .update({ allocation_status: decision })
      .in("allocation_id", ids)
      .eq("allocation_status", "proposed");

    if (updErr) throw updErr;

    await writeAuditLog(`BULK_${decision.toUpperCase()}`, "allocations", "batch", reviewer, {
      count: ids.length,
      decision,
      remarks: remarks || null,
    });

    res.json({
      status: "success",
      processed_count: ids.length,
      decision,
      message: `${ids.length} allocation(s) ${decision} successfully.`,
    });
  } catch (err) {
    console.error("Bulk approval error:", err.message);
    res.status(500).json({ status: "error", message: "Bulk decision failed" });
  }
});

app.get("/api/approvals", async (req, res) => {
  try {
    const [approvalsRes, allocationsRes, studentsRes, programsRes, batchesRes] = await Promise.all([
      supabase.from("approvals").select("*").order("approval_id", { ascending: false }).limit(500),
      supabase.from("allocations").select("allocation_id, student_id, program_id, batch_id"),
      supabase.from("students").select("student_id, name, department"),
      supabase.from("programs").select("program_id, program_name"),
      supabase.from("batches").select("batch_id, batch_name"),
    ]);

    if (approvalsRes.error) throw approvalsRes.error;

    const allocMap = new Map((allocationsRes.data || []).map((a) => [a.allocation_id, a]));
    const studentMap = new Map((studentsRes.data || []).map((s) => [s.student_id, s]));
    const programMap = new Map((programsRes.data || []).map((p) => [p.program_id, p.program_name]));
    const batchMap = new Map((batchesRes.data || []).map((b) => [b.batch_id, b.batch_name]));

    const rows = (approvalsRes.data || []).map((ap) => {
      const al = allocMap.get(ap.allocation_id) || {};
      const st = studentMap.get(al.student_id) || {};
      return {
        ...ap,
        student_id: al.student_id || "-",
        student_name: st.name || al.student_id || "-",
        department: st.department || "-",
        program_name: programMap.get(al.program_id) || al.program_id || "-",
        batch_name: batchMap.get(al.batch_id) || al.batch_id || "-",
      };
    });

    res.json({ status: "success", count: rows.length, approvals: rows });
  } catch (err) {
    console.error("Approvals fetch error:", err.message);
    res.status(500).json({ status: "error", message: "Could not fetch approval history" });
  }
});

app.get("/api/audit-logs", async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const { data, error } = await supabase
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;
    res.json({ status: "success", count: (data || []).length, logs: data || [] });
  } catch (err) {
    console.error("Audit logs fetch error:", err.message);
    res.status(500).json({ status: "error", message: "Could not fetch audit logs" });
  }
});

// ---------------------------------------------------------------------------
// AI Recommendation & Insights Routes (Python microservice + JS fallback)
// ---------------------------------------------------------------------------
app.get("/api/ai/insights", async (req, res) => {
  try {
    const core = await fetchCoreDatasets();
    const minCgpa = req.query.min_cgpa !== undefined ? Number(req.query.min_cgpa) : 7.0;
    const minAttendance = req.query.min_attendance !== undefined ? Number(req.query.min_attendance) : 75;
    const minAvgScore = req.query.min_avg_score !== undefined ? Number(req.query.min_avg_score) : 50;

    const result = await getCohortInsights({
      students: core.students,
      assessments: core.assessments,
      preferences: core.preferences,
      eligibility_results: core.eligibility,
      batches: core.batches,
      allocations: core.allocations,
      programs: core.programs,
      thresholds: { min_cgpa: minCgpa, min_attendance: minAttendance, min_avg_score: minAvgScore },
    });
    res.json(result);
  } catch (err) {
    console.error("AI insights error:", err.message);
    res.status(500).json({ status: "error", message: "Could not generate AI insights" });
  }
});

app.get("/api/ai/recommend/:studentId", async (req, res) => {
  try {
    const studentId = String(req.params.studentId || "").trim();
    const [studentRes, assessmentRes, prefRes, programsRes] = await Promise.all([
      supabase.from("students").select("*").eq("student_id", studentId).maybeSingle(),
      supabase.from("assesments").select("student_id, coding_score, dsa_score, aptitude_score").eq("student_id", studentId).maybeSingle(),
      supabase.from("preferences").select("student_id, program_id, preference_rank").eq("student_id", studentId).order("preference_rank", { ascending: true }),
      supabase.from("programs").select("*").order("program_id", { ascending: true }),
    ]);

    if (studentRes.error) throw studentRes.error;
    if (!studentRes.data) {
      return res.status(404).json({ status: "error", message: "Student not found" });
    }

    const programs = programsRes.data?.length ? programsRes.data : DEFAULT_PROGRAMS;
    const prefIds = (prefRes.data || []).map((p) => p.program_id);
    const result = await getStudentRecommendation(studentRes.data, assessmentRes.data, prefIds, programs);
    res.json({ status: "success", ...result });
  } catch (err) {
    console.error("AI recommendation error:", err.message);
    res.status(500).json({ status: "error", message: "Could not generate recommendation" });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`PEP-HOPE server running on port ${PORT}`);
});
