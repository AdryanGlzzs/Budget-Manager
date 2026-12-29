export function getEffectivePlan(subscription: {
  plan: string;
  status: string;
  currentPeriodEnd: Date | null;
} | null, now = new Date()): string {
  if (!subscription) return "Free";
  if (!["Pro", "Business"].includes(subscription.plan)) return "Free";
  if (subscription.status === "active") return subscription.plan;
  if (
    subscription.status === "cancelled" &&
    subscription.currentPeriodEnd &&
    subscription.currentPeriodEnd > now
  ) {
    return subscription.plan;
  }
  return "Free";
}
