# Visibility and access

An active school, verified tenant context and active membership are required. Teacher and parent accounts use mobile workflows. A school role must have the underlying permissions even when a menu is visible in a preview.

|Local role|Granted scope before plan and module filtering|
|---|---|
|School Admin|All seeded school grants including administrator CMS access|
|Principal|Read dashboard, students, attendance, staff and exams|
|Accountant|Read dashboard, fees and billing|
|Receptionist|Read dashboard and students|
|Exam Controller|Read dashboard and exams, manage exams|

|Local example|Effective restriction|
|---|---|
|A Basic|Dashboard, admissions, staff, attendance and analytics assignments. Website denied|
|B Standard|Plan excludes transport, website, library and inventory|
|C Premium|Transport denied locally. Analytics hidden in the menu only. Campus tools is school-specific|

These are development examples, not hardcoded plan tiers. Standard exclusions apply to every subscriber of that plan in this development database.

1. Start with enabled school assignments whose platform modules are available. Private website administration is a built-in capability for SCHOOL_ADMIN.
2. An existing subscription must be ACTIVE or TRIAL within its dates, including any trial cutoff. No grace interval is added. For compatibility, schools without a subscription retain assigned modules. Expiry removes module eligibility. Module-independent account or billing routes still require their own grants.
3. Plan exclusions and school module DENY remove access. ALLOW cannot provision a module or defeat a plan restriction.
4. The route registry checks required module and permissions. Backend handlers enforce their own checks. Buttons can also be filtered by action grants.
5. Menu visibility further filters the tree. Empty assignment lists mean unrestricted. Menu ALLOW can bypass the school list only. DENY hides the item. Hidden parents and empty groups affect presentation. Hiding Analytics alone keeps an authorized direct URL usable. To block use, revoke the relevant permission or module.

A role ID belongs to one school. Check the actual role UUID when names repeat across tenants. Previewing a different plan simulates eligibility on existing assignments and does not update the subscription.
