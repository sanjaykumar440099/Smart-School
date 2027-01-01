# Access checks

| Workflow | Read | Write |
|---|---|---|
| Years, classes and sections | admissions / school:students:read | school:students:manage |
| Subjects and profiles | staff / school:staff:read | school:staff:manage |
| Class teacher drawer | attendance / school:attendance:read | School admin with school:attendance:manage and attendance access |

A visible menu alone does not authorize a write. Keep tenant resolution and permission guards in place. The unit checks inspect student controller permission metadata and reader controls. Full cross-role HTTP checks remain pending.
