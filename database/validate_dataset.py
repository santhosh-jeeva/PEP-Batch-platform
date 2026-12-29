import pandas as pd

# Load dataset
df = pd.read_csv("students.csv")

print("========== DATASET INFORMATION ==========")
print("Rows:", len(df))
print("Columns:", len(df.columns))

print("\nColumn names:")
print(df.columns.tolist())


# 1. Missing values
print("\n========== MISSING VALUES ==========")
print(df.isnull().sum())


# 2. Duplicate student IDs
print("\n========== DUPLICATE IDs ==========")
print("Duplicate student IDs:",
      df["student_id"].duplicated().sum())


# 3. CGPA validation
print("\n========== CGPA VALIDATION ==========")

invalid_cgpa = df[
    (df["cgpa"] < 0) |
    (df["cgpa"] > 10)
]

print("Invalid CGPA:", len(invalid_cgpa))


# 4. Score validation
print("\n========== SCORE VALIDATION ==========")

score_columns = [
    "coding_score",
    "dsa_score",
    "aptitude_score",
    "communication_score"
]

for column in score_columns:

    invalid = df[
        (df[column] < 0) |
        (df[column] > 100)
    ]

    print(column, ":", len(invalid), "invalid")


# 5. Attendance validation
print("\n========== ATTENDANCE ==========")

invalid_attendance = df[
    (df["attendance"] < 0) |
    (df["attendance"] > 100)
]

print("Invalid attendance:",
      len(invalid_attendance))


# 6. Department validation
print("\n========== DEPARTMENT ==========")

valid_departments = [
    "CSE",
    "IT",
    "AI&DS",
    "ECE",
    "EEE",
    "Mechanical"
]

invalid_departments = df[
    ~df["department"].isin(valid_departments)
]

print("Invalid departments:",
      len(invalid_departments))


# 7. Domain validation
print("\n========== DOMAIN ==========")

valid_domains = [
    "AI/ML",
    "Data Science",
    "Web Development",
    "Cloud Computing",
    "Cybersecurity"
]

invalid_domains = df[
    ~df["preferred_domain"].isin(valid_domains)
]

print("Invalid domains:",
      len(invalid_domains))


# 8. Statistics
print("\n========== STATISTICS ==========")
print(df.describe())

print("\n========== VALIDATION COMPLETE ==========")