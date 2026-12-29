import pandas as pd

df = pd.read_csv("students.csv")

assessment_columns = [
    "student_id",
    "coding_score",
    "dsa_score",
    "aptitude_score"
]

assessment_df = df[assessment_columns]

assessment_df.to_csv(
    "assessments_import.csv",
    index=False
)

print("assessments_import.csv created!")
print("Number of records:", len(assessment_df))