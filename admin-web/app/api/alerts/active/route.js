import { NextResponse } from "next/server";
import { getActiveDisplayState } from "../../../../lib/server/priority";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const boardId = searchParams.get("boardId");
  const state = await getActiveDisplayState(boardId);
  return NextResponse.json(state);
}
