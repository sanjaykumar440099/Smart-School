WITH proposed AS (
 SELECT id,jsonb_agg(CASE WHEN m->>'parent'='transport' THEN m || CASE m->>'key'
 WHEN 'transport.vehicles' THEN '{"label":"Bus Management","hindi":"बस प्रबंधन"}'
 WHEN 'transport.drivers' THEN '{"label":"Driver Management","hindi":"चालक प्रबंधन"}'
 WHEN 'transport.routes' THEN '{"label":"Route Management","hindi":"मार्ग प्रबंधन"}'
 WHEN 'transport.students' THEN '{"label":"Student Allocation","hindi":"विद्यार्थी आवंटन"}'
 ELSE '{"enabled":false,"show":false,"archived":true}' END::jsonb ELSE m END ORDER BY i) menus
 FROM "SchoolNavigation",jsonb_array_elements(menus) WITH ORDINALITY AS items(m,i) GROUP BY id
), changed AS (
 UPDATE "SchoolNavigation" n SET menus=p.menus,revision=revision+1,"updatedAt"=now() FROM proposed p WHERE p.id=n.id AND n.menus IS DISTINCT FROM p.menus RETURNING n.*
)
INSERT INTO "NavigationRevision"(revision,action,reason,snapshot)
SELECT revision,'migration','Consolidate school transport',to_jsonb(changed) FROM changed;