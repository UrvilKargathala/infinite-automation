import { NextResponse } from "next/server";
import { loadStockRows, viaSql } from "@/lib/inventoryDb";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await loadStockRows(viaSql));
  } catch (err) {
    console.error("Failed to load stock", err);
    return NextResponse.json({ error: "Couldn't load stock levels" }, { status: 500 });
  }
}
