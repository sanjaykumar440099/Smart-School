INSERT INTO "PlatformModule" ("code","displayName") VALUES
('transport-gps','Transport · Mobile GPS'),
('transport-parent','Transport · Parent tracking'),
('transport-alerts','Transport · Arrival alerts'),
('transport-replay','Transport · Location history'),
('transport-road','Transport · Road routing'),
('transport-optimize','Transport · Route optimization')
ON CONFLICT ("code") DO NOTHING;
