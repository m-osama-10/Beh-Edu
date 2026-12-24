/**
 * أدوات تنسيق مشتركة للعرض — لا تحتوي أي بيانات وهمية.
 * كل البيانات المعروضة في المنصة تأتي من قاعدة البيانات عبر الـ APIs.
 */

export function formatPrice(price: number): string {
  return new Intl.NumberFormat("ar-EG", {
    style: "decimal",
    maximumFractionDigits: 0,
  }).format(price) + " ج.م";
}

export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours} س ${minutes} د`;
  return `${minutes} د`;
}

export function formatNumber(num: number): string {
  if (!Number.isFinite(num)) return "0";
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + "M";
  if (num >= 1000) return (num / 1000).toFixed(1) + "K";
  return num.toString();
}

export function formatRelativeTime(date: string): string {
  const now = Date.now();
  const past = new Date(date).getTime();
  const diff = Math.floor((now - past) / 1000);
  if (diff < 60) return "منذ ثانية";
  if (diff < 3600) return `منذ ${Math.floor(diff / 60)} دقيقة`;
  if (diff < 86400) return `منذ ${Math.floor(diff / 3600)} ساعة`;
  if (diff < 86400 * 7) return `منذ ${Math.floor(diff / 86400)} يوم`;
  if (diff < 86400 * 30) return `منذ ${Math.floor(diff / (86400 * 7))} أسبوع`;
  return `منذ ${Math.floor(diff / (86400 * 30))} شهر`;
}
