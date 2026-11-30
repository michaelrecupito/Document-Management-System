import { NextResponse } from "next/server";

/**
 * 303 redirect with a relative Location so the browser stays on the origin it used.
 * (Building an absolute URL from request.url can pick up the server's bind host instead,
 * which would drop the session cookie that was just set.) Callers pass a safe path.
 */
export function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: path } });
}
