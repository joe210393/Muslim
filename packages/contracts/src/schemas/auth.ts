import { z } from "zod";
import { passwordSchema, userRoleSchema } from "./common";

const phoneSchema = z
  .string()
  .trim()
  .min(1, "請填寫單位電話")
  .max(30)
  .regex(/^[0-9+\-()\s]{8,30}$/, "電話格式不正確");

export const registerRequestSchema = z
  .object({
    displayName: z.string().trim().min(1).max(100),
    email: z.string().trim().email().max(320),
    password: passwordSchema,
    confirmPassword: z.string(),
    organizationName: z.string().trim().min(1).max(200),
    organizationNameEn: z.string().trim().min(1).max(200),
    taxId: z.string().trim().regex(/^\d{8}$/, "統一編號暫定為 8 位數字（海外規則待確認）"),
    /** 單位負責人；寫入 Organization.contactName，申請草稿會帶入。 */
    contactName: z.string().trim().min(1, "請填寫負責人姓名").max(100),
    contactPhone: phoneSchema,
    address: z.string().trim().min(1).max(300),
    addressEn: z.string().trim().min(1).max(300),
    businessRegistrationName: z.string().trim().min(1).max(200),
    businessRegistrationAddress: z.string().trim().min(1).max(300),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "兩次密碼不一致",
  });

export const loginRequestSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(72),
});

export const demoSwitchRequestSchema = z.object({
  email: z.string().trim().email().max(320),
});

export const forgotPasswordRequestSchema = z.object({
  email: z.string().trim().email(),
});

export const resetPasswordRequestSchema = z
  .object({
    token: z.string().min(20),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "兩次密碼不一致",
  });

export const changePasswordRequestSchema = z
  .object({
    currentPassword: z.string().min(1).max(72),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "兩次密碼不一致",
  });

export const publicUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string(),
  role: userRoleSchema,
  organizationId: z.string().uuid().nullable(),
  isActive: z.boolean(),
  featureKeys: z.array(z.string()),
});

export const authResponseSchema = z.object({
  user: publicUserSchema,
  csrfToken: z.string(),
});

export const messageResponseSchema = z.object({
  message: z.string(),
});

export const csrfResponseSchema = z.object({
  csrfToken: z.string(),
});

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type DemoSwitchRequest = z.infer<typeof demoSwitchRequestSchema>;
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
export type PublicUser = z.infer<typeof publicUserSchema>;
