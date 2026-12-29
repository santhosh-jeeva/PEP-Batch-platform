import pandas as pd

# Read original dataset
df = pd.read_csv("students.csv")

# Keep only columns needed for students table
student_columns = [
    "student_id",
    "name",
    "department",
    "year",
    "cgpa",
    "attendance",
    "communication_score",
    "projects_count",
    "internship_experience"
]

students_df = df[student_columns]

# Create new CSV
students_df.to_csv("students_import.csv", index=False)

print("students_import.csv created successfully!")
print("Number of students:", len(students_df))
print("Columns:")
print(students_df.columns.tolist())