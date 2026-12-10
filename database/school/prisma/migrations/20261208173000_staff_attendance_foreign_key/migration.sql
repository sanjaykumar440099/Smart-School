DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'StaffAttendance_staffMemberId_fkey'
          AND conrelid = '"StaffAttendance"'::regclass
    ) THEN
        ALTER TABLE "StaffAttendance"
        ADD CONSTRAINT "StaffAttendance_staffMemberId_fkey"
        FOREIGN KEY ("staffMemberId") REFERENCES "StaffMember"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
