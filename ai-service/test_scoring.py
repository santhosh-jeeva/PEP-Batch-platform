"""Unit tests for the PEP-HOPE AI Recommendation & Analytics service."""

from app import app
from scoring import generate_cohort_insights, recommend_for_student


SAMPLE_STUDENTS = [
    {
        "student_id": "STU001",
        "name": "Harish M",
        "department": "AI&DS",
        "year": 3,
        "cgpa": 9.1,
        "attendance": 94,
        "communication_score": 84,
        "projects_count": 3,
        "internship_experience": "Yes",
        "preferred_domain": "AI/ML",
    },
    {
        "student_id": "STU002",
        "name": "Aishwarya B",
        "department": "CSE",
        "year": 3,
        "cgpa": 6.4,
        "attendance": 68,
        "communication_score": 55,
        "projects_count": 1,
        "internship_experience": "No",
        "preferred_domain": "Web Development",
    },
]

SAMPLE_ASSESSMENTS = [
    {"student_id": "STU001", "coding_score": 95, "dsa_score": 92, "aptitude_score": 88},
    {"student_id": "STU002", "coding_score": 58, "dsa_score": 45, "aptitude_score": 42},
]


def test_recommend_strong_student():
    rec = recommend_for_student(
        SAMPLE_STUDENTS[0],
        SAMPLE_ASSESSMENTS[0],
        preferred_program_ids=["P001"],
    )
    assert rec["student_id"] == "STU001"
    assert rec["readiness_tier"] == "Placement Ready"
    assert rec["best_fit_program"]["program_id"] == "P001"
    assert rec["preference_alignment"] == "Strong Match"
    assert len(rec["recommended_programs"]) == 5


def test_recommend_identifies_gaps():
    rec = recommend_for_student(
        SAMPLE_STUDENTS[1],
        SAMPLE_ASSESSMENTS[1],
        preferred_program_ids=["P003"],
    )
    gap_areas = {g["area"] for g in rec["skill_gaps"]}
    assert "CGPA" in gap_areas
    assert "Attendance" in gap_areas
    assert "DSA Score" in gap_areas


def test_cohort_insights_bottlenecks():
    result = generate_cohort_insights(
        students=SAMPLE_STUDENTS,
        assessments=SAMPLE_ASSESSMENTS,
        preferences=[
            {"student_id": "STU001", "program_id": "P001", "preference_rank": 1},
            {"student_id": "STU002", "program_id": "P003", "preference_rank": 1},
        ],
    )
    assert result["cohort_summary"]["total_students"] == 2
    assert result["eligibility_bottlenecks"]["fail_cgpa"] == 1
    assert result["eligibility_bottlenecks"]["fail_attendance"] == 1
    assert result["eligibility_bottlenecks"]["fail_avg_score"] == 1
    assert len(result["department_analytics"]) == 2
    assert len(result["top_recommendations"]) >= 1


def test_flask_endpoints():
    client = app.test_client()
    assert client.get("/health").status_code == 200

    res = client.post(
        "/recommend",
        json={"student": SAMPLE_STUDENTS[0], "assessment": SAMPLE_ASSESSMENTS[0]},
    )
    assert res.status_code == 200
    assert res.get_json()["recommendation"]["student_id"] == "STU001"

    ins = client.post(
        "/insights",
        json={"students": SAMPLE_STUDENTS, "assessments": SAMPLE_ASSESSMENTS},
    )
    assert ins.status_code == 200
    assert ins.get_json()["cohort_summary"]["total_students"] == 2
