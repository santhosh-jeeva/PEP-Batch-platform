
import pandas as pd
from pathlib import Path

# Locate the database folder
BASE_DIR = Path(__file__).resolve().parent

# Read the original student dataset
input_file = BASE_DIR / "students.csv"
df = pd.read_csv(input_file)

# Map each preferred domain to its program ID
program_mapping = {
    "AI/ML": "P001",
    "Data Science": "P002",
    "Web Development": "P003",
    "Cloud Computing": "P004",
    "Cybersecurity": "P005",
}

# Keep only the required columns
preferences = df[["student_id", "preferred_domain"]].copy()

# Convert domain names into program IDs
preferences["program_id"] = preferences["preferred_domain"].map(
    program_mapping
)

# Each student has one recorded preference, ranked first
preferences["preference_rank"] = 1

# Stop if any domain doesn't match the mapping
if preferences["program_id"].isna().any():
    unknown = preferences.loc[
        preferences["program_id"].isna(),
        "preferred_domain"
    ].unique()
    raise ValueError(f"Unknown preferred domains: {unknown}")

# Prepare the CSV for Supabase
preferences = preferences[
    ["student_id", "program_id", "preference_rank"]
]

output_file = BASE_DIR / "preferences_import.csv"
preferences.to_csv(output_file, index=False)

print(f"Created: {output_file}")
print(f"Total preferences: {len(preferences)}")
print(preferences.head(10).to_string(index=False))
