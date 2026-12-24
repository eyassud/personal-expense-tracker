import { connection } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";

export async function GET() {
  // Wait for a real request so the build never contacts the database.
  await connection();

  try {
    const { connection: db } = await connectToDatabase();
    await db.db!.admin().ping();
    return Response.json({ status: "ok" });
  } catch (error) {
    console.error("Database health check failed:", error);
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
