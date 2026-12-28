import type { Metadata } from "next";
import NotificationsPageContent from "@/components/Notifications/NotificationsPageContent";

export const metadata: Metadata = {
  title: "알림 | Drawing Verse",
  description: "Drawing Verse의 최근 알림을 확인하고 읽음 처리합니다.",
};

export default function NotificationsPage() {
  return <NotificationsPageContent />;
}
