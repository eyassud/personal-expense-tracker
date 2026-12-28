import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { requireUserId } from "@/lib/auth/current-user";
import { connectToDatabase } from "@/lib/db/connect";
import { User } from "@/lib/db/models/user";

export const getProfile = cache(async () => {
  const userId = await requireUserId();
  await connectToDatabase();
  const user = await User.findOne({ _id: userId }).select("name email").lean();
  if (!user) redirect("/login"); // The account no longer exists.
  return { name: user.name, email: user.email };
});
