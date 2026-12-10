import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { CalendarApp } from "@/components/calendar/CalendarApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return <CalendarApp currentUser={user} />;
}
