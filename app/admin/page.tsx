import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (user.role !== "admin") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-muted/20 p-4 text-center">
        <div className="max-w-md rounded-2xl border bg-background p-8 shadow-xs">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="size-6" />
          </div>
          <h1 className="text-xl font-bold">ไม่มีสิทธิ์เข้าถึงหน้านี้ (403)</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            หน้าจัดการสมาชิกสงวนไว้สำหรับผู้ใช้ที่มีสิทธิ์{" "}
            <span className="font-semibold text-foreground">admin</span> เท่านั้น
          </p>
          <Button asChild className="mt-5 bg-blue-600 text-white hover:bg-blue-700">
            <Link href="/">กลับไปหน้าปฏิทิน</Link>
          </Button>
        </div>
      </div>
    );
  }

  return <AdminDashboard currentUser={user} />;
}
