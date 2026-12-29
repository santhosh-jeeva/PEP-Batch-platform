import pandas as pd

# Read CSV
df = pd.read_csv("students.csv")

print("Dataset loaded successfully!")

print("\nNumber of students:")
print(len(df))

print("\nNumber of columns:")
print(len(df.columns))

print("\nColumn names:")
print(df.columns.tolist())

print("\nFirst 5 students:")
print(df.head())