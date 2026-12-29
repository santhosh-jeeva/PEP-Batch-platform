# PEP/HOPE Database Design

## 1. Students Table

Purpose:
Stores basic information about students.

Columns:

- student_id - Primary Key
- name
- department
- year
- cgpa
- attendance
- communication_score
- projects_count
- internship_experience


## 2. Assessments Table

Purpose:
Stores student assessment scores.

Columns:

- assessment_id - Primary Key
- student_id - Foreign Key → students.student_id
- coding_score
- dsa_score
- aptitude_score


## 3. Programs Table

Purpose:
Stores available training domains.

Columns:

- program_id - Primary Key
- program_name
- description

Programs:

- AI/ML
- Data Science
- Web Development
- Cloud Computing
- Cybersecurity


## 4. Preferences Table

Purpose:
Stores student training preferences.

Columns:

- preference_id - Primary Key
- student_id - Foreign Key → students.student_id
- program_id - Foreign Key → programs.program_id
- priority


## 5. Batches Table

Purpose:
Stores training batches and their capacity.

Columns:

- batch_id - Primary Key
- program_id - Foreign Key → programs.program_id
- batch_name
- capacity


## 6. Allocations Table

Purpose:
Stores the final training allocation.

Columns:

- allocation_id - Primary Key
- student_id - Foreign Key → students.student_id
- program_id - Foreign Key → programs.program_id
- batch_id - Foreign Key → batches.batch_id
- status
- allocated_at


## 7. Eligibility Results Table

Purpose:
Stores the result of the eligibility rule engine.

Columns:

- eligibility_id - Primary Key
- student_id - Foreign Key → students.student_id
- is_eligible
- reason
- checked_at


## 8. Rankings Table

Purpose:
Stores calculated student rankings.

Columns:

- ranking_id - Primary Key
- student_id - Foreign Key → students.student_id
- final_score
- rank_position
- calculated_at


## 9. Approvals Table

Purpose:
Stores administrator approval decisions.

Columns:

- approval_id - Primary Key
- allocation_id - Foreign Key → allocations.allocation_id
- approved_by
- decision
- reason
- approved_at


## 10. Audit Logs Table

Purpose:
Stores important actions performed in the system.

Columns:

- log_id - Primary Key
- user_id
- action
- entity_type
- entity_id
- details
- created_at


# Database Relationships

Students → Assessments

Students → Preferences

Programs → Preferences

Programs → Batches

Students → Eligibility Results

Students → Rankings

Students → Allocations

Programs → Allocations

Batches → Allocations

Allocations → Approvals