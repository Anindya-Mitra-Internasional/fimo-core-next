import { requireContext } from "@/lib/platform";
import NotificationCenter from "@/components/NotificationCenter";

export default async function NotificationsPage() {
  const ctx = await requireContext("platform.notifications.view");
  return <NotificationCenter fullPage canCreateLetter={ctx.permissions.includes("branding.documents.manage")} />;
}
