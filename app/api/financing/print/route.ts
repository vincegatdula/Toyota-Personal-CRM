import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { getFinancingPrintData } from "@/lib/data/records";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const context = await getAuthContext();
    if (!context.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const data = await getFinancingPrintData(id);
    if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 });
  }
}
