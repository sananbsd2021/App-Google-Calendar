import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { AuthForm } from "@/components/auth/AuthForm";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  let isFirstUser = false;
  try {
    await connectDB();
    isFirstUser = (await User.countDocuments()) === 0;
  } catch {
    isFirstUser = false;
  }

  return <AuthForm mode="register" isFirstUser={isFirstUser} />;
}
