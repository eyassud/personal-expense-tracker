import "server-only";
import { Types } from "mongoose";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";

/** The signed-in user's ID, or null. Deduplicated within one render. */
export const getUserId = cache(async () => {
  const id = (await auth())?.user?.id;
  return id ? new Types.ObjectId(id) : null;
});

/** For pages, Server Actions and the data layer. */
export async function requireUserId() {
  return (await getUserId()) ?? redirect("/login");
}
