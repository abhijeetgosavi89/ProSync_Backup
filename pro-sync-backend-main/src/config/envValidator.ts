import { z } from "zod";

/**
 * 🔒 Environment Variable Validator
 * Uses Zod to validate all required env vars at startup.
 * Crashes early with clear error messages instead of silent undefined bugs at runtime.
 */

const envSchema = z.object({
  // Database
  DB_URI_PROD: z.string().optional(),
  DB_URI_DEV: z.string().optional(),

  // Server
  PORT: z.coerce.number().default(8080),
  FORCE_HTTP: z.enum(["true", "false"]).default("false"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

  // Authentication
  JWT_SECRET: z.string().min(10, "JWT_SECRET must be at least 10 characters"),

  // SSL (optional — auto-generates in dev)
  SSL_KEY_PATH: z.string().optional(),
  SSL_CERT_PATH: z.string().optional(),

  // Email (optional — features degrade gracefully)
  EMAIL_USER: z.string().optional(),
  EMAIL_PASS: z.string().optional(),

  // VAPID keys for web push (optional)
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),

  // AI (optional)
  GEMINI_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),

  // Allowed origins
  ALLOWED_ORIGINS: z.string().optional(),

  // Field encryption for Aadhaar / PAN / bank numbers (32 bytes: 64 hex chars or base64).
  // Optional at boot so existing deployments start; HR private-data endpoints return 503 until set.
  PII_ENCRYPTION_KEY: z
    .string()
    .refine((v) => /^[0-9a-fA-F]{64}$/.test(v) || Buffer.from(v, "base64").length === 32, "PII_ENCRYPTION_KEY must be 32 bytes (64 hex chars or base64)")
    .optional(),
}).refine(
  (data) => data.DB_URI_PROD || data.DB_URI_DEV,
  { message: "At least one of DB_URI_PROD or DB_URI_DEV must be set", path: ["DB_URI_PROD"] }
);

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(): EnvConfig {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error("❌ [ENV VALIDATION] Invalid environment variables:");
    result.error.issues.forEach((issue) => {
      console.error(`  • ${issue.path.join(".")}: ${issue.message}`);
    });
    console.error("\n💡 Fix the above issues in your .env file and restart.");
    process.exit(1);
  }

  if (!result.data.PII_ENCRYPTION_KEY) {
    console.warn("⚠️  [ENV] PII_ENCRYPTION_KEY is not set — employees can't save Aadhaar/PAN/bank details until it is. Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"");
  }
  console.log("✅ [ENV] All environment variables validated successfully");
  return result.data;
}
