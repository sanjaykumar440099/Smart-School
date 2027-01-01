-- Inherit existing permissions and overrides. Never replace customized menus.
UPDATE "SchoolNavigation" n SET menus = n.menus || (
 SELECT jsonb_build_array(item || jsonb_build_object(
   'key','academics.classes','route','academics.classes','label','Classes & Sections',
   'hindi','कक्षाएँ और अनुभाग','icon','mortarboard'))
 FROM jsonb_array_elements(n.menus) item WHERE item->>'route'='academics.academic-years'
 LIMIT 1
), revision = revision + 1, "updatedAt"=now()
WHERE menus @> '[{"route":"academics.academic-years"}]'
AND NOT EXISTS (SELECT FROM jsonb_array_elements(n.menus) m WHERE m->>'key'='academics.classes' OR m->>'route'='academics.classes');
