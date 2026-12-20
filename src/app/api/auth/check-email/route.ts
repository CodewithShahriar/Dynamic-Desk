import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json();
  const email = String(body.email || "").trim().toLowerCase();

  if (!email) {
    return NextResponse.json({ error: "Email address is required." }, { status: 400 });
  }

  const rawAllowed = process.env.ALLOWED_LOGIN_EMAILS || "";
  const allowedList = rawAllowed
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (allowedList.length === 0) {
    return NextResponse.json(
      { error: "ALLOWED_LOGIN_EMAILS is not configured on the server." },
      { status: 403 }
    );
  }

  if (!allowedList.includes(email)) {
    return NextResponse.json(
      { error: "Access denied: this email is not authorized for Dynamic Desk." },
      { status: 403 }
    );
  }

  return NextResponse.json({ allowed: true, email });
}
