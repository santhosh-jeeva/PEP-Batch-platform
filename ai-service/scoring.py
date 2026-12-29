"""PEP-HOPE AI Scoring, Domain-Fit Recommendation & Cohort Analytics Engine."""

from __future__ import annotations

from collections import defaultdict
from typing import Any

# Default program catalog matching the PEP-HOPE database design
DEFAULT_PROGRAMS = [
    {"program_id": "P001", "program_name": "AI/ML"},
    {"program_id": "P002", "program_name": "Data Science"},
    {"program_id": "P003", "program_name": "Web Development"},
    {"program_id": "P004", "program_name": "Cloud Computing"},
    {"program_id": "P005", "program_name": "Cybersecurity"},
]

# Skill weights per training domain (each sums to 1.0)
DOMAIN_WEIGHTS: dict[str, dict[str, float]] = {
    "AI/ML": {
        "coding": 0.25,
        "dsa": 0.28,
        "aptitude": 0.20,
        "cgpa_norm": 0.12,
        "communication": 0.05,
        "projects_norm": 0.06,
        "internship_norm": 0.04,
    },
    "Data Science": {
        "coding": 0.20,
        "dsa": 0.16,
        "aptitude": 0.28,
        "cgpa_norm": 0.14,
        "communication": 0.12,
        "projects_norm": 0.06,
        "internship_norm": 0.04,
    },
    "Web Development": {
        "coding": 0.28,
        "dsa": 0.18,
        "aptitude": 0.12,
        "cgpa_norm": 0.07,
        "communication": 0.15,
        "projects_norm": 0.14,
        "internship_norm": 0.06,
    },
    "Cloud Computing": {
        "coding": 0.22,
        "dsa": 0.20,
        "aptitude": 0.18,
        "cgpa_norm": 0.10,
        "communication": 0.10,
        "projects_norm": 0.10,
        "internship_norm": 0.10,
    },
    "Cybersecurity": {
        "coding": 0.20,
        "dsa": 0.20,
        "aptitude": 0.25,
        "cgpa_norm": 0.12,
        "communication": 0.10,
        "projects_norm": 0.07,
        "internship_norm": 0.06,
    },
}

DEPARTMENT_BONUS: dict[str, dict[str, float]] = {
    "CSE": {"AI/ML": 3.0, "Web Development": 3.0, "Cloud Computing": 2.5, "Cybersecurity": 2.5, "Data Science": 2.0},
    "IT": {"Web Development": 3.5, "Cloud Computing": 3.0, "Cybersecurity": 2.5, "Data Science": 2.0, "AI/ML": 2.0},
    "AI&DS": {"AI/ML": 4.0, "Data Science": 4.0, "Cloud Computing": 1.5, "Web Development": 1.0, "Cybersecurity": 1.0},
    "ECE": {"Cybersecurity": 2.5, "Cloud Computing": 2.0, "AI/ML": 1.5, "Data Science": 1.5, "Web Development": 1.0},
    "EEE": {"Cloud Computing": 2.0, "Data Science": 2.0, "Cybersecurity": 1.5, "AI/ML": 1.0, "Web Development": 1.0},
    "Mechanical": {"Data Science": 2.0, "AI/ML": 1.5, "Cloud Computing": 1.5, "Cybersecurity": 1.0, "Web Development": 1.0},
}

DOMAIN_RATIONALE: dict[str, str] = {
    "AI/ML": "Strong algorithmic reasoning and mathematical problem-solving fit.",
    "Data Science": "High analytical aptitude paired with academic consistency and communication.",
    "Web Development": "Strong coding execution with hands-on project output and collaboration.",
    "Cloud Computing": "Balanced engineering fundamentals, projects, and practical exposure.",
    "Cybersecurity": "Sharp analytical aptitude, structured thinking, and technical rigor.",
}

SKILL_TIPS: dict[str, str] = {
    "coding": "Practice timed coding drills focusing on clean implementations and debugging.",
    "dsa": "Strengthen core data structures, recursion, graphs, and complexity analysis.",
    "aptitude": "Complete daily quantitative, logical reasoning, and probability sets.",
    "communication": "Join mock interviews, technical presentations, and group discussions.",
    "attendance": "Improve class and lab consistency to meet placement eligibility thresholds.",
    "cgpa": "Prioritize core semester coursework and internal assessments.",
    "projects": "Build 1-2 deployed capstone projects with documented architecture.",
    "internship": "Target a short-term internship, open-source contribution, or industry lab.",
}


def _to_float(value: Any, default: float = 0.0) -> float:
    try:
        if value is None or value == "":
            return default
        return float(value)
    except (TypeError, ValueError):
        return default


def _has_internship(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value > 0
    return str(value or "").strip().lower() in {"yes", "true", "1", "y"}


def _clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


def normalize_features(student: dict[str, Any], assessment: dict[str, Any] | None = None) -> dict[str, float]:
    a = assessment or {}
    coding = _clamp(_to_float(a.get("coding_score", student.get("coding_score")), 0.0))
    dsa = _clamp(_to_float(a.get("dsa_score", student.get("dsa_score")), 0.0))
    aptitude = _clamp(_to_float(a.get("aptitude_score", student.get("aptitude_score")), 0.0))
    cgpa = max(0.0, min(10.0, _to_float(student.get("cgpa"), 0.0)))
    attendance = _clamp(_to_float(student.get("attendance"), 0.0))
    communication = _clamp(_to_float(student.get("communication_score"), 0.0))
    projects_count = max(0.0, _to_float(student.get("projects_count"), 0.0))
    has_internship = 1.0 if _has_internship(student.get("internship_experience")) else 0.0

    return {
        "coding": coding,
        "dsa": dsa,
        "aptitude": aptitude,
        "cgpa": cgpa,
        "cgpa_norm": cgpa * 10.0,
        "attendance": attendance,
        "communication": communication,
        "projects_count": projects_count,
        "projects_norm": _clamp(projects_count * 25.0),
        "internship_norm": 100.0 if has_internship else 20.0,
        "has_internship": has_internship,
    }


def compute_readiness_score(features: dict[str, float]) -> float:
    score = (
        features["coding"] * 0.25
        + features["dsa"] * 0.20
        + features["aptitude"] * 0.15
        + features["cgpa_norm"] * 0.12
        + features["communication"] * 0.10
        + features["attendance"] * 0.06
        + features["projects_norm"] * 0.07
        + features["internship_norm"] * 0.05
    )
    return round(_clamp(score), 2)


def readiness_tier(score: float) -> str:
    if score >= 80:
        return "Placement Ready"
    if score >= 68:
        return "High Potential"
    if score >= 55:
        return "Needs Upskilling"
    return "Foundation Needed"


def recommend_for_student(
    student: dict[str, Any],
    assessment: dict[str, Any] | None = None,
    preferred_program_ids: list[str] | None = None,
    programs: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    program_list = programs or DEFAULT_PROGRAMS
    program_name_by_id = {p["program_id"]: p["program_name"] for p in program_list}
    program_id_by_name = {p["program_name"]: p["program_id"] for p in program_list}

    pref_ids = list(preferred_program_ids or [])
    if not pref_ids and student.get("preferred_domain"):
        mapped = program_id_by_name.get(str(student["preferred_domain"]).strip())
        if mapped:
            pref_ids.append(mapped)
    pref_set = set(pref_ids)

    features = normalize_features(student, assessment)
    readiness = compute_readiness_score(features)
    dept = str(student.get("department") or "").strip()

    recommendations = []
    for prog in program_list:
        pid = prog["program_id"]
        pname = prog["program_name"]
        weights = DOMAIN_WEIGHTS.get(pname)
        if not weights:
            continue

        raw_fit = sum(features[key] * weight for key, weight in weights.items())
        dept_bonus = DEPARTMENT_BONUS.get(dept, {}).get(pname, 1.0)
        pref_bonus = 2.0 if pid in pref_set else 0.0
        fit_score = round(_clamp(raw_fit + dept_bonus + pref_bonus), 2)

        recommendations.append(
            {
                "program_id": pid,
                "program_name": pname,
                "fit_score": fit_score,
                "matches_preference": pid in pref_set,
                "rationale": DOMAIN_RATIONALE.get(pname, "Aligned with student performance profile."),
            }
        )

    recommendations.sort(key=lambda item: (-item["fit_score"], item["program_name"]))

    top_two_ids = {item["program_id"] for item in recommendations[:2]}
    if not pref_set:
        alignment = "No Preference"
    elif recommendations and recommendations[0]["program_id"] in pref_set:
        alignment = "Strong Match"
    elif pref_set & top_two_ids:
        alignment = "Good Match"
    else:
        alignment = "Consider Alternative"

    strengths = []
    if features["coding"] >= 80:
        strengths.append("Coding Proficiency")
    if features["dsa"] >= 80:
        strengths.append("DSA & Problem Solving")
    if features["aptitude"] >= 80:
        strengths.append("Analytical Aptitude")
    if features["communication"] >= 80:
        strengths.append("Communication Skills")
    if features["cgpa"] >= 8.2:
        strengths.append("Academic Excellence")
    if features["projects_count"] >= 3:
        strengths.append("Strong Project Portfolio")
    if features["has_internship"] > 0:
        strengths.append("Industry Exposure")
    if not strengths:
        best_metric = max(
            [
                ("Coding", features["coding"]),
                ("DSA", features["dsa"]),
                ("Aptitude", features["aptitude"]),
                ("Communication", features["communication"]),
            ],
            key=lambda x: x[1],
        )
        strengths.append(f"Relative Strength in {best_metric[0]}")

    gap_checks = [
        ("cgpa", features["cgpa"], 7.0, "CGPA"),
        ("attendance", features["attendance"], 75, "Attendance"),
        ("coding", features["coding"], 65, "Coding Score"),
        ("dsa", features["dsa"], 65, "DSA Score"),
        ("aptitude", features["aptitude"], 65, "Aptitude Score"),
        ("communication", features["communication"], 65, "Communication"),
        ("projects", features["projects_count"], 2, "Projects"),
    ]
    skill_gaps = [
        {
            "area": label,
            "current": round(value, 2),
            "target": target,
            "recommendation": SKILL_TIPS[key],
        }
        for key, value, target, label in gap_checks
        if value < target
    ]
    if features["has_internship"] == 0:
        skill_gaps.append(
            {
                "area": "Internship",
                "current": 0,
                "target": 1,
                "recommendation": SKILL_TIPS["internship"],
            }
        )

    return {
        "student_id": student.get("student_id"),
        "name": student.get("name"),
        "department": dept,
        "readiness_score": readiness,
        "readiness_tier": readiness_tier(readiness),
        "best_fit_program": recommendations[0] if recommendations else None,
        "preferred_programs": [
            {"program_id": pid, "program_name": program_name_by_id.get(pid, pid)}
            for pid in pref_ids
        ],
        "preference_alignment": alignment,
        "recommended_programs": recommendations,
        "strengths": strengths,
        "skill_gaps": skill_gaps[:6],
    }


def generate_cohort_insights(
    students: list[dict[str, Any]],
    assessments: list[dict[str, Any]] | None = None,
    preferences: list[dict[str, Any]] | None = None,
    eligibility_results: list[dict[str, Any]] | None = None,
    batches: list[dict[str, Any]] | None = None,
    allocations: list[dict[str, Any]] | None = None,
    programs: list[dict[str, Any]] | None = None,
    thresholds: dict[str, float] | None = None,
) -> dict[str, Any]:
    program_list = programs or DEFAULT_PROGRAMS
    th = thresholds or {}
    min_cgpa = _to_float(th.get("min_cgpa"), 7.0)
    min_attendance = _to_float(th.get("min_attendance"), 75.0)
    min_avg_score = _to_float(th.get("min_avg_score"), 50.0)

    assessment_map = {a["student_id"]: a for a in (assessments or []) if a.get("student_id")}
    eligibility_map = {e["student_id"]: e for e in (eligibility_results or []) if e.get("student_id")}
    pref_map: dict[str, list[str]] = defaultdict(list)
    for pref in sorted(preferences or [], key=lambda p: _to_float(p.get("preference_rank"), 99)):
        if pref.get("student_id") and pref.get("program_id"):
            pref_map[pref["student_id"]].append(pref["program_id"])

    program_name_by_id = {p["program_id"]: p["program_name"] for p in program_list}

    total_students = len(students)
    if total_students == 0:
        return {
            "cohort_summary": {
                "total_students": 0,
                "average_readiness": 0,
                "tier_distribution": {},
                "alignment_distribution": {},
                "preference_match_rate": 0,
            },
            "eligibility_bottlenecks": {},
            "department_analytics": [],
            "domain_demand": [],
            "skill_averages": {},
            "top_recommendations": [],
            "student_recommendations": [],
        }

    tier_counts: dict[str, int] = {
        "Placement Ready": 0,
        "High Potential": 0,
        "Needs Upskilling": 0,
        "Foundation Needed": 0,
    }
    alignment_counts: dict[str, int] = defaultdict(int)
    dept_buckets: dict[str, list[dict[str, float]]] = defaultdict(list)
    dept_eligible: dict[str, int] = defaultdict(int)
    dept_total: dict[str, int] = defaultdict(int)

    preferred_counts: dict[str, int] = defaultdict(int)
    recommended_counts: dict[str, int] = defaultdict(int)
    capacity_by_program: dict[str, int] = defaultdict(int)
    allocated_by_program: dict[str, int] = defaultdict(int)

    for b in batches or []:
        capacity_by_program[b["program_id"]] += int(_to_float(b.get("capacity"), 0))
    for alloc in allocations or []:
        if alloc.get("allocation_status") != "rejected":
            allocated_by_program[alloc["program_id"]] += 1

    fail_cgpa = 0
    fail_attendance = 0
    fail_avg_score = 0
    missing_scores = 0
    sum_features = defaultdict(float)
    student_recs = []

    for stu in students:
        sid = stu.get("student_id")
        a = assessment_map.get(sid)
        prefs = pref_map.get(sid, [])
        feat = normalize_features(stu, a)
        rec = recommend_for_student(stu, a, prefs, program_list)
        student_recs.append(rec)

        tier_counts[rec["readiness_tier"]] += 1
        alignment_counts[rec["preference_alignment"]] += 1

        if prefs:
            preferred_counts[prefs[0]] += 1
        if rec["best_fit_program"]:
            recommended_counts[rec["best_fit_program"]["program_id"]] += 1

        dept = rec["department"] or "Unknown"
        dept_buckets[dept].append({**feat, "readiness": rec["readiness_score"]})
        dept_total[dept] += 1

        elig = eligibility_map.get(sid)
        if elig is not None:
            if elig.get("is_eligible"):
                dept_eligible[dept] += 1
        else:
            has_a = a is not None and all(a.get(k) is not None for k in ("coding_score", "dsa_score", "aptitude_score"))
            avg_s = (feat["coding"] + feat["dsa"] + feat["aptitude"]) / 3.0 if has_a else None
            if feat["cgpa"] >= min_cgpa and feat["attendance"] >= min_attendance and avg_s is not None and avg_s >= min_avg_score:
                dept_eligible[dept] += 1

        if feat["cgpa"] < min_cgpa:
            fail_cgpa += 1
        if feat["attendance"] < min_attendance:
            fail_attendance += 1

        has_inline_scores = all(stu.get(k) is not None for k in ("coding_score", "dsa_score", "aptitude_score"))
        has_table_scores = a is not None and all(a.get(k) is not None for k in ("coding_score", "dsa_score", "aptitude_score"))
        if not (has_table_scores or has_inline_scores):
            missing_scores += 1
        else:
            avg_s = (feat["coding"] + feat["dsa"] + feat["aptitude"]) / 3.0
            if avg_s < min_avg_score:
                fail_avg_score += 1

        for key in ("coding", "dsa", "aptitude", "communication", "attendance", "cgpa_norm"):
            sum_features[key] += feat[key]
        sum_features["readiness"] += rec["readiness_score"]

    avg_readiness = round(sum_features["readiness"] / total_students, 2)
    matched = alignment_counts.get("Strong Match", 0) + alignment_counts.get("Good Match", 0)
    with_pref = total_students - alignment_counts.get("No Preference", 0)
    match_rate = round((matched / with_pref) * 100, 1) if with_pref else 0.0

    department_analytics = []
    for dept in sorted(dept_buckets.keys()):
        rows = dept_buckets[dept]
        n = len(rows)
        department_analytics.append(
            {
                "department": dept,
                "students": n,
                "eligible_rate": round((dept_eligible[dept] / n) * 100, 1) if n else 0,
                "avg_cgpa": round(sum(r["cgpa"] for r in rows) / n, 2),
                "avg_coding": round(sum(r["coding"] for r in rows) / n, 1),
                "avg_dsa": round(sum(r["dsa"] for r in rows) / n, 1),
                "avg_aptitude": round(sum(r["aptitude"] for r in rows) / n, 1),
                "avg_communication": round(sum(r["communication"] for r in rows) / n, 1),
                "avg_attendance": round(sum(r["attendance"] for r in rows) / n, 1),
                "avg_readiness": round(sum(r["readiness"] for r in rows) / n, 1),
            }
        )
    department_analytics.sort(key=lambda d: -d["avg_readiness"])

    domain_demand = []
    for prog in program_list:
        pid = prog["program_id"]
        pname = prog["program_name"]
        demand = preferred_counts.get(pid, 0)
        ai_fit = recommended_counts.get(pid, 0)
        cap = capacity_by_program.get(pid, 0)
        alloc = allocated_by_program.get(pid, 0)
        domain_demand.append(
            {
                "program_id": pid,
                "program_name": pname,
                "preferred_count": demand,
                "ai_recommended_count": ai_fit,
                "capacity": cap,
                "allocated": alloc,
                "seat_gap": max(0, demand - cap) if cap > 0 else 0,
            }
        )

    skill_averages = {
        "coding": round(sum_features["coding"] / total_students, 1),
        "dsa": round(sum_features["dsa"] / total_students, 1),
        "aptitude": round(sum_features["aptitude"] / total_students, 1),
        "communication": round(sum_features["communication"] / total_students, 1),
        "attendance": round(sum_features["attendance"] / total_students, 1),
        "cgpa_scaled": round(sum_features["cgpa_norm"] / total_students, 1),
    }

    # Generate actionable narrative insights
    top_recommendations = []
    bottleneck_pairs = [
        ("CGPA below threshold", fail_cgpa),
        ("Attendance below threshold", fail_attendance),
        ("Average assessment score below threshold", fail_avg_score),
    ]
    top_bottleneck = max(bottleneck_pairs, key=lambda x: x[1])
    if top_bottleneck[1] > 0:
        top_recommendations.append(
            f"Primary eligibility bottleneck: {top_bottleneck[0]} affects {top_bottleneck[1]} students ({round(top_bottleneck[1] / total_students * 100, 1)}% of cohort)."
        )

    weakest_skill = min(
        [("Coding", skill_averages["coding"]), ("DSA", skill_averages["dsa"]), ("Aptitude", skill_averages["aptitude"]), ("Communication", skill_averages["communication"])],
        key=lambda x: x[1],
    )
    top_recommendations.append(
        f"Lowest average skill area is {weakest_skill[0]} ({weakest_skill[1]}/100). Schedule targeted bootcamps to lift overall placement readiness."
    )

    oversubscribed = [d for d in domain_demand if d["seat_gap"] > 0]
    if oversubscribed:
        biggest = max(oversubscribed, key=lambda d: d["seat_gap"])
        top_recommendations.append(
            f"{biggest['program_name']} has {biggest['preferred_count']} first-choice applicants for {biggest['capacity']} seats (gap of {biggest['seat_gap']}). Consider expanding batch capacity or offering 2nd-choice tracks."
        )

    if with_pref > 0:
        misaligned = alignment_counts.get("Consider Alternative", 0)
        if misaligned > 0:
            top_recommendations.append(
                f"{misaligned} students ({round(misaligned / with_pref * 100, 1)}%) selected a preferred domain outside their top-2 AI skill fits — advising them on alternatives could improve outcomes."
            )

    return {
        "cohort_summary": {
            "total_students": total_students,
            "average_readiness": avg_readiness,
            "tier_distribution": tier_counts,
            "alignment_distribution": dict(alignment_counts),
            "preference_match_rate": match_rate,
        },
        "eligibility_bottlenecks": {
            "fail_cgpa": fail_cgpa,
            "fail_attendance": fail_attendance,
            "fail_avg_score": fail_avg_score,
            "missing_scores": missing_scores,
            "thresholds": {
                "min_cgpa": min_cgpa,
                "min_attendance": min_attendance,
                "min_avg_score": min_avg_score,
            },
        },
        "department_analytics": department_analytics,
        "domain_demand": domain_demand,
        "skill_averages": skill_averages,
        "top_recommendations": top_recommendations,
        "student_recommendations": sorted(
            student_recs, key=lambda r: (-r["readiness_score"], str(r["student_id"]))
        ),
    }
