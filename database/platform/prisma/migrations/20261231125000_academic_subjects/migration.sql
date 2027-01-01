-- Inherit existing permissions and overrides. Never replace customized menus.
UPDATE "SchoolNavigation" n SET menus = n.menus || (
 SELECT jsonb_build_array(item || jsonb_build_object(
   'key','academics.subjects','route','academics.subjects','label','Subjects',
   'hindi','विषय','icon','book','module','staff'))
 FROM jsonb_array_elements(n.menus) item WHERE item->>'route'='academics.academic-years'
 LIMIT 1
), revision = revision + 1, "updatedAt"=now()
WHERE menus @> '[{"route":"academics.academic-years"}]'
AND NOT EXISTS (SELECT FROM jsonb_array_elements(n.menus) m WHERE m->>'key'='academics.subjects' OR m->>'route'='academics.subjects');
