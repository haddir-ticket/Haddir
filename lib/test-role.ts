export type TestRole = "owner" | "admin-supervisor" | "event-supervisor" | "organizer" | "advertiser" | "normal-user";

export const TEST_ROLE_STORAGE_KEY = "haddir-test-role";

export const TEST_ROLES: { value: TestRole; label: string }[] = [
  { value: "owner", label: "مالك المنصة (owner)" },
  { value: "admin-supervisor", label: "مشرف إداري (admin supervisor)" },
  { value: "event-supervisor", label: "مشرف فعاليات (event supervisor)" },
  { value: "organizer", label: "منظم (organizer)" },
  { value: "advertiser", label: "معلن (advertiser)" },
  { value: "normal-user", label: "مستخدم عادي (normal user)" },
];

export const ROLE_UI: Record<TestRole, { label: string; href: string } | null> = {
  owner: { label: "لوحة الإدارة", href: "/role/owner" },
  "admin-supervisor": { label: "لوحة الإدارة", href: "/role/admin-supervisor" },
  "event-supervisor": { label: "مراجعة الحجوزات", href: "/role/event-supervisor" },
  organizer: { label: "مسح التذاكر", href: "/role/organizer" },
  advertiser: { label: "لوحة المتابعة", href: "/role/advertiser" },
  "normal-user": null,
};

const validRoles = new Set<TestRole>(TEST_ROLES.map(({ value }) => value));

export function getTestRole(): TestRole {
  if (typeof window === "undefined") return "normal-user";
  const value = window.localStorage.getItem(TEST_ROLE_STORAGE_KEY);
  return value && validRoles.has(value as TestRole) ? value as TestRole : "normal-user";
}

export function setTestRole(role: TestRole): void {
  if (typeof window === "undefined" || !validRoles.has(role)) return;
  window.localStorage.setItem(TEST_ROLE_STORAGE_KEY, role);
}
