WITH changed AS (
UPDATE "SchoolNavigation" n SET menus=(
SELECT jsonb_agg(v ORDER BY i,j) FROM jsonb_array_elements(n.menus) WITH ORDINALITY e(m,i)
CROSS JOIN LATERAL (
 SELECT CASE WHEN m->>'key'='fees' THEN m||'{"label":"Fees Management","hindi":"शुल्क प्रबंधन","type":"GROUP","route":""}'::jsonb
 WHEN m->>'parent'='fees' THEN m||'{"show":false,"archived":true,"enabled":false}'::jsonb ELSE m END AS v,0 j
 UNION ALL SELECT m||jsonb_build_object('key','fees.'||k,'route','fees.'||k,'label',en,'hindi',hi,'parent','fees','type','ROUTE'),ord FROM (VALUES ('setup','Class-wise Fee Setup','कक्षावार शुल्क निर्धारण',1),('discount','Student Fee Discount','विद्यार्थी शुल्क छूट',2),('collection','Fee Collection','शुल्क संग्रह',3),('records','Monthly Fee Records','मासिक शुल्क विवरण',4),('reports','Fee Reports','शुल्क रिपोर्ट',5)) x(k,en,hi,ord) WHERE m->>'key'='fees'
) f), revision=revision+1,"updatedAt"=now()
WHERE menus @> '[{"key":"fees"}]' AND NOT menus @> '[{"key":"fees.setup"}]' RETURNING n.*)
INSERT INTO "NavigationRevision"(revision,action,reason,snapshot)
SELECT revision,'migration','School fees workspace',to_jsonb(changed) FROM changed;