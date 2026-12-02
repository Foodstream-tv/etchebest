import { NextResponse } from "next/server";

const ALLOWED_EVENTS = new Set(["page_view", "cta_click"]);

function cleanString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : undefined;
}

export async function POST(req: Request) {
  try {
    const raw: unknown = await req.json();
    if (!raw || typeof raw !== "object") {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const body = raw as Record<string, unknown>;
    const event = cleanString(body.event, 32);
    if (!event || !ALLOWED_EVENTS.has(event)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    console.log(
      JSON.stringify({
        type: "analytics",
        ts: new Date().toISOString(),
        event,
        path: cleanString(body.path, 120) ?? "",
        cta: cleanString(body.cta, 60),
        utm_source: cleanString(body.utm_source, 60) ?? "direct",
        utm_medium: cleanString(body.utm_medium, 60),
        utm_campaign: cleanString(body.utm_campaign, 60),
      })
    );

    return new NextResponse(null, { status: 204 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
