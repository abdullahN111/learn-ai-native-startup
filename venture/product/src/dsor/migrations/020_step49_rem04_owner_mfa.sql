-- Step 49 (REM-04): Owner MFA (Better Auth `twoFactor()` Plugin — TOTP + Backup Codes).
-- 1. Adds `"twoFactorEnabled"` BOOLEAN DEFAULT false column to Better Auth `"user"` table.
-- 2. Creates Better Auth 1.7.x `"twoFactor"` table storing TOTP secret, encrypted/hashed backup
--    codes, verification state, and brute-force lockout counters (`failedVerificationCount`,
--    `lockedUntil`), scoped to `"user"("id")` with ON DELETE CASCADE.
-- 100% additive & idempotent. Zero PII and zero real customer data.
-- Enforced strictly on password-based `owner` logins; OIDC/SAML SSO users authenticate via their IdP.

ALTER TABLE "user"
  ADD COLUMN IF NOT EXISTS "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "twoFactor" (
  "id" TEXT PRIMARY KEY,
  "secret" TEXT NOT NULL,
  "backupCodes" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "verified" BOOLEAN NOT NULL DEFAULT true,
  "failedVerificationCount" INTEGER NOT NULL DEFAULT 0,
  "lockedUntil" TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_two_factor_secret
  ON "twoFactor"("secret");

CREATE INDEX IF NOT EXISTS idx_two_factor_user_id
  ON "twoFactor"("userId");
