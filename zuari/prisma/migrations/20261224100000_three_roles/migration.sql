-- ZUARI now uses three roles: Director, Site Engineer, Accountant.
-- The other enum values stay (so they can return later), but nobody holds them after this.

-- Project Managers become Directors; Site Supervisors become Site Engineers.
UPDATE "User" SET "role" = 'DIRECTOR' WHERE "role" = 'PROJECT_MANAGER';
UPDATE "User" SET "role" = 'SITE_ENGINEER' WHERE "role" = 'SITE_SUPERVISOR';

-- Contractor logins are deactivated and signed out everywhere. Their contractor companies, crews and workers stay.
UPDATE "User" SET "active" = false, "tokenVersion" = "tokenVersion" + 1 WHERE "role" = 'CONTRACTOR' AND "active" = true;

-- Custom roles are switched off: everyone gets the standard permissions of their role. Saved custom roles are kept.
UPDATE "User" SET "customRoleId" = NULL WHERE "customRoleId" IS NOT NULL;
