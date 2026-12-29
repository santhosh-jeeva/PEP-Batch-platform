const AI_SERVICE_URL = (process.env.AI_SERVICE_URL || "http://localhost:5001").replace(/\/+$/, "");

const DEFAULT_PROGRAMS = [
  { program_id: "P001", program_name: "AI/ML" },
  { program_id: "P002", program_name: "Data Science" },
  { program_id: "P003", program_name: "Web Development" },
  { program_id: "P004", program_name: "Cloud Computing" },
  { program_id: "P005", program_name: "Cybersecurity" },
];

const DOMAIN_WEIGHTS = {
  "AI/ML": { coding: 0.25, dsa: 0.28, aptitude: 0.2, cgpa_norm: 0.12, communication: 0.05, projects_norm: 0.06, internship_norm: 0.04 },
  "Data Science": { coding: 0.2, dsa: 0.16, aptitude: 0.28, cgpa_norm: 0.14, communication: 0.12, projects_norm: 0.06, internship_norm: 0.04 },
  "Web Development": { coding: 0.28, dsa: 0.18, aptitude: 0.12, cgpa_norm: 0.07, communication: 0.15, projects_norm: 0.14, internship_norm: 0.06 },
  "Cloud Computing": { coding: 0.22, dsa: 0.2, aptitude: 0.18, cgpa_norm: 0.1, communication: 0.1, projects_norm: 0.1, internship_norm: 0.1 },
  Cybersecurity: { coding: 0.2, dsa: 0.2, aptitude: 0.25, cgpa_norm: 0.12, communication: 0.1, projects_norm: 0.07, internship_norm: 0.06 },
};

const DEPARTMENT_BONUS = {
  CSE: { "AI/ML": 3.0, "Web Development": 3.0, "Cloud Computing": 2.5, Cybersecurity: 2.5, "Data Science": 2.0 },
  IT: { "Web Development": 3.5, "Cloud Computing": 3.0, Cybersecurity: 2.5, "Data Science": 2.0, "AI/ML": 2.0 },
  "AI&DS": { "AI/ML": 4.0, "Data Science": 4.0, "Cloud Computing": 1.5, "Web Development": 1.0, Cybersecurity: 1.0 },
  ECE: { Cybersecurity: 2.5, "Cloud Computing": 2.0, "AI/ML": 1.5, "Data Science": 1.5, "Web Development": 1.0 },
  EEE: { "Cloud Computing": 2.0, "Data Science": 2.0, Cybersecurity: 1.5, "AI/ML": 1.0, "Web Development": 1.0 },
  Mechanical: { "Data Science": 2.0, "AI/ML": 1.5, "Cloud Computing": 1.5, Cybersecurity: 1.0, "Web Development": 1.0 },
};

const DOMAIN_RATIONALE = {
  "AI/ML": "Strong algorithmic reasoning and mathematical problem-solving fit.",
  "Data Science": "High analytical aptitude paired with academic consistency and communication.",
  "Web Development": "Strong coding execution with hands-on project output and collaboration.",
  "Cloud Computing": "Balanced engineering fundamentals, projects, and practical exposure.",
  Cybersecurity: "Sharp analytical aptitude, structured thinking, and technical rigor.",
};

const SKILL_TIPS = {
  coding: "Practice timed coding drills focusing on clean implementations and debugging.",
  dsa: "Strengthen core data structures, recursion, graphs, and complexity analysis.",
  aptitude: "Complete daily quantitative, logical reasoning, and probability sets.",
  communication: "Join mock interviews, technical presentations, and group discussions.",
  attendance: "Improve class and lab consistency to meet placement eligibility thresholds.",
  cgpa: "Prioritize core semester coursework and internal assessments.",
  projects: "Build 1-2 deployed capstone projects with documented architecture.",
  internship: "Target a short-term internship, open-source contribution, or industry lab.",
};

const clamp = (val, min = 0, max = 100) => Math.max(min, Math.min(max, val));
const toNum = (val, fallback = 0) => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};
const hasInternship = (val) => {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val > 0;
  return ["yes", "true", "1", "y"].includes(String(val || "").trim().toLowerCase());
};

function normalizeFeatures(student, assessment = null) {
  const a = assessment || {};
  const coding = clamp(toNum(a.coding_score ?? student.coding_score, 0));
  const dsa = clamp(toNum(a.dsa_score ?? student.dsa_score, 0));
  const aptitude = clamp(toNum(a.aptitude_score ?? student.aptitude_score, 0));
  const cgpa = clamp(toNum(student.cgpa, 0), 0, 10);
  const attendance = clamp(toNum(student.attendance, 0));
  const communication = clamp(toNum(student.communication_score, 0));
  const projectsCount = Math.max(0, toNum(student.projects_count, 0));
  const internship = hasInternship(student.internship_experience) ? 1 : 0;

  return {
    coding,
    dsa,
    aptitude,
    cgpa,
    cgpa_norm: cgpa * 10,
    attendance,
    communication,
    projects_count: projectsCount,
    projects_norm: clamp(projectsCount * 25),
    internship_norm: internship ? 100 : 20,
    has_internship: internship,
  };
}

function getTier(score) {
  if (score >= 80) return "Placement Ready";
  if (score >= 68) return "High Potential";
  if (score >= 55) return "Needs Upskilling";
  return "Foundation Needed";
}

function fallbackRecommend(student, assessment, preferredProgramIds, programs) {
  const programList = programs?.length ? programs : DEFAULT_PROGRAMS;
  const programNameById = Object.fromEntries(programList.map((p) => [p.program_id, p.program_name]));
  const prefIds = preferredProgramIds || [];
  const prefSet = new Set(prefIds);

  const f = normalizeFeatures(student, assessment);
  const readiness = Number(
    clamp(
      f.coding * 0.25 +
        f.dsa * 0.2 +
        f.aptitude * 0.15 +
        f.cgpa_norm * 0.12 +
        f.communication * 0.1 +
        f.attendance * 0.06 +
        f.projects_norm * 0.07 +
        f.internship_norm * 0.05
    ).toFixed(2)
  );
  const dept = String(student.department || "").trim();

  const recommendedPrograms = programList
    .filter((p) => DOMAIN_WEIGHTS[p.program_name])
    .map((p) => {
      const weights = DOMAIN_WEIGHTS[p.program_name];
      const raw = Object.entries(weights).reduce((sum, [key, w]) => sum + f[key] * w, 0);
      const deptBonus = DEPARTMENT_BONUS[dept]?.[p.program_name] ?? 1.0;
      const prefBonus = prefSet.has(p.program_id) ? 2.0 : 0.0;
      return {
        program_id: p.program_id,
        program_name: p.program_name,
        fit_score: Number(clamp(raw + deptBonus + prefBonus).toFixed(2)),
        matches_preference: prefSet.has(p.program_id),
        rationale: DOMAIN_RATIONALE[p.program_name] || "Aligned with student profile.",
      };
    })
    .sort((a, b) => b.fit_score - a.fit_score || a.program_name.localeCompare(b.program_name));

  const topTwoIds = new Set(recommendedPrograms.slice(0, 2).map((p) => p.program_id));
  let alignment = "No Preference";
  if (prefSet.size > 0) {
    if (recommendedPrograms[0] && prefSet.has(recommendedPrograms[0].program_id)) {
      alignment = "Strong Match";
    } else if ([...prefSet].some((id) => topTwoIds.has(id))) {
      alignment = "Good Match";
    } else {
      alignment = "Consider Alternative";
    }
  }

  const strengths = [];
  if (f.coding >= 80) strengths.push("Coding Proficiency");
  if (f.dsa >= 80) strengths.push("DSA & Problem Solving");
  if (f.aptitude >= 80) strengths.push("Analytical Aptitude");
  if (f.communication >= 80) strengths.push("Communication Skills");
  if (f.cgpa >= 8.2) strengths.push("Academic Excellence");
  if (f.projects_count >= 3) strengths.push("Strong Project Portfolio");
  if (f.has_internship) strengths.push("Industry Exposure");
  if (!strengths.length) {
    const best = [
      ["Coding", f.coding],
      ["DSA", f.dsa],
      ["Aptitude", f.aptitude],
      ["Communication", f.communication],
    ].sort((a, b) => b[1] - a[1])[0];
    strengths.push(`Relative Strength in ${best[0]}`);
  }

  const gapChecks = [
    ["cgpa", f.cgpa, 7.0, "CGPA"],
    ["attendance", f.attendance, 75, "Attendance"],
    ["coding", f.coding, 65, "Coding Score"],
    ["dsa", f.dsa, 65, "DSA Score"],
    ["aptitude", f.aptitude, 65, "Aptitude Score"],
    ["communication", f.communication, 65, "Communication"],
    ["projects", f.projects_count, 2, "Projects"],
  ];
  const skillGaps = gapChecks
    .filter(([, val, target]) => val < target)
    .map(([key, val, target, label]) => ({
      area: label,
      current: Number(val.toFixed(2)),
      target,
      recommendation: SKILL_TIPS[key],
    }));
  if (!f.has_internship) {
    skillGaps.push({
      area: "Internship",
      current: 0,
      target: 1,
      recommendation: SKILL_TIPS.internship,
    });
  }

  return {
    student_id: student.student_id,
    name: student.name,
    department: dept,
    readiness_score: readiness,
    readiness_tier: getTier(readiness),
    best_fit_program: recommendedPrograms[0] || null,
    preferred_programs: prefIds.map((id) => ({ program_id: id, program_name: programNameById[id] || id })),
    preference_alignment: alignment,
    recommended_programs: recommendedPrograms,
    strengths,
    skill_gaps: skillGaps.slice(0, 6),
  };
}

function fallbackInsights({ students, assessments, preferences, eligibility_results, batches, allocations, programs, thresholds }) {
  const programList = programs?.length ? programs : DEFAULT_PROGRAMS;
  const minCgpa = toNum(thresholds?.min_cgpa, 7.0);
  const minAttendance = toNum(thresholds?.min_attendance, 75);
  const minAvgScore = toNum(thresholds?.min_avg_score, 50);

  const assessmentMap = new Map((assessments || []).map((a) => [a.student_id, a]));
  const eligMap = new Map((eligibility_results || []).map((e) => [e.student_id, e]));
  const prefMap = new Map();
  for (const pref of [...(preferences || [])].sort((a, b) => toNum(a.preference_rank, 99) - toNum(b.preference_rank, 99))) {
    if (!prefMap.has(pref.student_id)) prefMap.set(pref.student_id, []);
    prefMap.get(pref.student_id).push(pref.program_id);
  }

  const total = students.length;
  if (total === 0) {
    return {
      cohort_summary: { total_students: 0, average_readiness: 0, tier_distribution: {}, alignment_distribution: {}, preference_match_rate: 0 },
      eligibility_bottlenecks: { fail_cgpa: 0, fail_attendance: 0, fail_avg_score: 0, missing_scores: 0 },
      department_analytics: [],
      domain_demand: [],
      skill_averages: {},
      top_recommendations: [],
      student_recommendations: [],
    };
  }

  const tierCounts = { "Placement Ready": 0, "High Potential": 0, "Needs Upskilling": 0, "Foundation Needed": 0 };
  const alignmentCounts = {};
  const deptBuckets = new Map();
  const preferredCounts = {};
  const recommendedCounts = {};
  const capacityByProgram = {};
  const allocatedByProgram = {};

  for (const b of batches || []) capacityByProgram[b.program_id] = (capacityByProgram[b.program_id] || 0) + toNum(b.capacity, 0);
  for (const al of allocations || []) {
    if (al.allocation_status !== "rejected") {
      allocatedByProgram[al.program_id] = (allocatedByProgram[al.program_id] || 0) + 1;
    }
  }

  let failCgpa = 0;
  let failAttendance = 0;
  let failAvgScore = 0;
  let missingScores = 0;
  const sums = { coding: 0, dsa: 0, aptitude: 0, communication: 0, attendance: 0, cgpa_norm: 0, readiness: 0 };
  const studentRecs = [];

  for (const stu of students) {
    const a = assessmentMap.get(stu.student_id) || null;
    const prefs = prefMap.get(stu.student_id) || [];
    const f = normalizeFeatures(stu, a);
    const rec = fallbackRecommend(stu, a, prefs, programList);
    studentRecs.push(rec);

    tierCounts[rec.readiness_tier] = (tierCounts[rec.readiness_tier] || 0) + 1;
    alignmentCounts[rec.preference_alignment] = (alignmentCounts[rec.preference_alignment] || 0) + 1;

    if (prefs[0]) preferredCounts[prefs[0]] = (preferredCounts[prefs[0]] || 0) + 1;
    if (rec.best_fit_program) {
      const bid = rec.best_fit_program.program_id;
      recommendedCounts[bid] = (recommendedCounts[bid] || 0) + 1;
    }

    const dept = rec.department || "Unknown";
    if (!deptBuckets.has(dept)) deptBuckets.set(dept, { rows: [], eligible: 0 });
    const bucket = deptBuckets.get(dept);
    bucket.rows.push({ ...f, readiness: rec.readiness_score });

    const elig = eligMap.get(stu.student_id);
    const hasScores = a && a.coding_score != null && a.dsa_score != null && a.aptitude_score != null;
    const avgScore = hasScores ? (f.coding + f.dsa + f.aptitude) / 3 : null;
    if (elig) {
      if (elig.is_eligible) bucket.eligible += 1;
    } else if (f.cgpa >= minCgpa && f.attendance >= minAttendance && avgScore !== null && avgScore >= minAvgScore) {
      bucket.eligible += 1;
    }

    if (f.cgpa < minCgpa) failCgpa += 1;
    if (f.attendance < minAttendance) failAttendance += 1;
    if (!hasScores) missingScores += 1;
    else if (avgScore < minAvgScore) failAvgScore += 1;

    sums.coding += f.coding;
    sums.dsa += f.dsa;
    sums.aptitude += f.aptitude;
    sums.communication += f.communication;
    sums.attendance += f.attendance;
    sums.cgpa_norm += f.cgpa_norm;
    sums.readiness += rec.readiness_score;
  }

  const matched = (alignmentCounts["Strong Match"] || 0) + (alignmentCounts["Good Match"] || 0);
  const withPref = total - (alignmentCounts["No Preference"] || 0);

  const avg = (arr, key) => Number((arr.reduce((s, r) => s + r[key], 0) / arr.length).toFixed(1));
  const departmentAnalytics = [...deptBuckets.entries()]
    .map(([department, { rows, eligible }]) => ({
      department,
      students: rows.length,
      eligible_rate: Number(((eligible / rows.length) * 100).toFixed(1)),
      avg_cgpa: Number((rows.reduce((s, r) => s + r.cgpa, 0) / rows.length).toFixed(2)),
      avg_coding: avg(rows, "coding"),
      avg_dsa: avg(rows, "dsa"),
      avg_aptitude: avg(rows, "aptitude"),
      avg_communication: avg(rows, "communication"),
      avg_attendance: avg(rows, "attendance"),
      avg_readiness: avg(rows, "readiness"),
    }))
    .sort((a, b) => b.avg_readiness - a.avg_readiness);

  const domainDemand = programList.map((p) => {
    const demand = preferredCounts[p.program_id] || 0;
    const capacity = capacityByProgram[p.program_id] || 0;
    return {
      program_id: p.program_id,
      program_name: p.program_name,
      preferred_count: demand,
      ai_recommended_count: recommendedCounts[p.program_id] || 0,
      capacity,
      allocated: allocatedByProgram[p.program_id] || 0,
      seat_gap: capacity > 0 ? Math.max(0, demand - capacity) : 0,
    };
  });

  const skillAverages = {
    coding: Number((sums.coding / total).toFixed(1)),
    dsa: Number((sums.dsa / total).toFixed(1)),
    aptitude: Number((sums.aptitude / total).toFixed(1)),
    communication: Number((sums.communication / total).toFixed(1)),
    attendance: Number((sums.attendance / total).toFixed(1)),
    cgpa_scaled: Number((sums.cgpa_norm / total).toFixed(1)),
  };

  const topRecommendations = [];
  const bottleneck = [
    ["CGPA below threshold", failCgpa],
    ["Attendance below threshold", failAttendance],
    ["Average assessment score below threshold", failAvgScore],
  ].sort((a, b) => b[1] - a[1])[0];
  if (bottleneck[1] > 0) {
    topRecommendations.push(
      `Primary eligibility bottleneck: ${bottleneck[0]} affects ${bottleneck[1]} students (${((bottleneck[1] / total) * 100).toFixed(1)}% of cohort).`
    );
  }
  const weakest = [
    ["Coding", skillAverages.coding],
    ["DSA", skillAverages.dsa],
    ["Aptitude", skillAverages.aptitude],
    ["Communication", skillAverages.communication],
  ].sort((a, b) => a[1] - b[1])[0];
  topRecommendations.push(
    `Lowest average skill area is ${weakest[0]} (${weakest[1]}/100). Schedule targeted bootcamps to lift overall placement readiness.`
  );
  const oversubscribed = domainDemand.filter((d) => d.seat_gap > 0).sort((a, b) => b.seat_gap - a.seat_gap)[0];
  if (oversubscribed) {
    topRecommendations.push(
      `${oversubscribed.program_name} has ${oversubscribed.preferred_count} first-choice applicants for ${oversubscribed.capacity} seats (gap of ${oversubscribed.seat_gap}). Consider expanding batch capacity or offering 2nd-choice tracks.`
    );
  }
  const misaligned = alignmentCounts["Consider Alternative"] || 0;
  if (withPref > 0 && misaligned > 0) {
    topRecommendations.push(
      `${misaligned} students (${((misaligned / withPref) * 100).toFixed(1)}%) selected a preferred domain outside their top-2 AI skill fits — advising them on alternatives could improve outcomes.`
    );
  }

  return {
    cohort_summary: {
      total_students: total,
      average_readiness: Number((sums.readiness / total).toFixed(2)),
      tier_distribution: tierCounts,
      alignment_distribution: alignmentCounts,
      preference_match_rate: withPref > 0 ? Number(((matched / withPref) * 100).toFixed(1)) : 0,
    },
    eligibility_bottlenecks: {
      fail_cgpa: failCgpa,
      fail_attendance: failAttendance,
      fail_avg_score: failAvgScore,
      missing_scores: missingScores,
      thresholds: { min_cgpa: minCgpa, min_attendance: minAttendance, min_avg_score: minAvgScore },
    },
    department_analytics: departmentAnalytics,
    domain_demand: domainDemand,
    skill_averages: skillAverages,
    top_recommendations: topRecommendations,
    student_recommendations: studentRecs
      .sort((a, b) => b.readiness_score - a.readiness_score || String(a.student_id).localeCompare(String(b.student_id)))
      .slice(0, 20),
  };
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) {
      throw new Error(`AI service returned ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function checkAiHealth() {
  try {
    const data = await fetchJsonWithTimeout(`${AI_SERVICE_URL}/health`, {}, 1500);
    return { connected: true, url: AI_SERVICE_URL, details: data };
  } catch {
    return { connected: false, url: AI_SERVICE_URL, fallback: "builtin-scoring-engine" };
  }
}

async function getStudentRecommendation(student, assessment, preferredProgramIds, programs) {
  try {
    const data = await fetchJsonWithTimeout(`${AI_SERVICE_URL}/recommend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        student,
        assessment,
        preferred_program_ids: preferredProgramIds,
        programs,
      }),
    });
    return { engine: "python-ai-service", recommendation: data.recommendation };
  } catch {
    return {
      engine: "builtin-fallback",
      recommendation: fallbackRecommend(student, assessment, preferredProgramIds, programs),
    };
  }
}

async function getCohortInsights(payload) {
  try {
    const data = await fetchJsonWithTimeout(`${AI_SERVICE_URL}/insights`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }, 4000);
    return { engine: "python-ai-service", ...data };
  } catch {
    return { engine: "builtin-fallback", status: "success", ...fallbackInsights(payload) };
  }
}

module.exports = {
  AI_SERVICE_URL,
  DEFAULT_PROGRAMS,
  checkAiHealth,
  getStudentRecommendation,
  getCohortInsights,
};
