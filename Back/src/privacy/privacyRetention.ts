import { EMAIL_LOG_RETENTION_DAYS, SESSION_RETENTION_DAYS } from "./privacyConstants";

export function getPrivacyRetentionCutoffs(now: Date) {
  return {
    emailLogsBefore: new Date(now.getTime() - EMAIL_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000),
    sessionsBefore: new Date(now.getTime() - SESSION_RETENTION_DAYS * 24 * 60 * 60 * 1000),
  };
}
