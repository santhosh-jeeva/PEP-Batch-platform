"""PEP-HOPE AI Recommendation & Analytics Microservice."""

from __future__ import annotations

import os
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv
from flask import Flask, jsonify, request

from scoring import DEFAULT_PROGRAMS, generate_cohort_insights, recommend_for_student

load_dotenv()

app = Flask(__name__)

# Minimal CORS headers without extra dependencies
@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response


@app.route("/health", methods=["GET"])
def health():
    return jsonify(
        {
            "status": "success",
            "service": "pep-hope-ai-service",
            "message": "AI Recommendation & Analytics Service is running",
        }
    )


@app.route("/recommend", methods=["POST"])
def recommend():
    payload = request.get_json(silent=True) or {}

    if payload.get("student"):
        rec = recommend_for_student(
            student=payload["student"],
            assessment=payload.get("assessment"),
            preferred_program_ids=payload.get("preferred_program_ids"),
            programs=payload.get("programs") or DEFAULT_PROGRAMS,
        )
        return jsonify({"status": "success", "recommendation": rec})

    students = payload.get("students") or []
    assessments = payload.get("assessments") or []
    preferences = payload.get("preferences") or []
    programs = payload.get("programs") or DEFAULT_PROGRAMS

    assessment_map = {a["student_id"]: a for a in assessments if a.get("student_id")}
    pref_map: dict[str, list[str]] = {}
    for pref in sorted(preferences, key=lambda p: p.get("preference_rank", 99)):
        sid = pref.get("student_id")
        pid = pref.get("program_id")
        if sid and pid:
            pref_map.setdefault(sid, []).append(pid)

    recommendations = [
        recommend_for_student(
            student=stu,
            assessment=assessment_map.get(stu.get("student_id")),
            preferred_program_ids=pref_map.get(stu.get("student_id")),
            programs=programs,
        )
        for stu in students
    ]
    return jsonify(
        {
            "status": "success",
            "count": len(recommendations),
            "recommendations": recommendations,
        }
    )


@app.route("/insights", methods=["POST"])
def insights():
    payload = request.get_json(silent=True) or {}
    result = generate_cohort_insights(
        students=payload.get("students") or [],
        assessments=payload.get("assessments") or [],
        preferences=payload.get("preferences") or [],
        eligibility_results=payload.get("eligibility_results") or [],
        batches=payload.get("batches") or [],
        allocations=payload.get("allocations") or [],
        programs=payload.get("programs") or DEFAULT_PROGRAMS,
        thresholds=payload.get("thresholds") or {},
    )
    # Trim full per-student array unless explicitly requested to keep responses snappy
    if not payload.get("include_students", False):
        result["student_recommendations"] = result["student_recommendations"][:20]
    return jsonify({"status": "success", **result})


@app.route("/dataset-insights", methods=["GET"])
def dataset_insights():
    csv_path = Path(__file__).resolve().parent.parent / "database" / "students.csv"
    if not csv_path.exists():
        return jsonify({"status": "error", "message": "students.csv not found"}), 404

    df = pd.read_csv(csv_path)
    students = df.to_dict(orient="records")
    result = generate_cohort_insights(students=students, programs=DEFAULT_PROGRAMS)
    result["student_recommendations"] = result["student_recommendations"][:20]
    return jsonify({"status": "success", "source": "students.csv", **result})


if __name__ == "__main__":
    port = int(os.getenv("AI_SERVICE_PORT", os.getenv("PORT", "5001")))
    app.run(host="0.0.0.0", port=port, debug=False)
