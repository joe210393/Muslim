-- 單據退回改為待補繳費證明，避免恢復未付款後被原期限逾期作廢
ALTER TYPE "payment_status" ADD VALUE IF NOT EXISTS 'RECEIPT_RETURNED';
