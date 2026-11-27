import { NextRequest, NextResponse } from 'next/server';
import { boundedBody } from '@/lib/request-body';
async function forward(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const path = (await params).path.join('/');
  if (
    !(
      request.method === 'GET' &&
      /^projects(?:\/[a-z0-9-]+(?:\/units|\/explorer(?:\/units)?)?)?$/.test(
        path,
      )
    ) &&
    !(request.method === 'POST' && ['inquiries', 'appointments'].includes(path))
  )
    return NextResponse.json({ message: 'Not found' }, { status: 404 });
  if (request.method === 'POST') {
    try {
      const origin = new URL(request.headers.get('origin') ?? '');
      if (
        !['http:', 'https:'].includes(origin.protocol) ||
        origin.host !== request.headers.get('host')
      )
        throw new Error();
    } catch {
      return NextResponse.json({ message: 'Invalid origin' }, { status: 403 });
    }
  }
  let body: string | undefined;
  try {
    body =
      request.method === 'POST' ? await boundedBody(request, 24000) : undefined;
  } catch {
    return NextResponse.json({ message: 'Request too large' }, { status: 413 });
  }
  if (body && body.length > 6000)
    return NextResponse.json({ message: 'Request too large' }, { status: 413 });
  try {
    const response = await fetch(
      `${process.env.API_URL ?? 'http://127.0.0.1:4000'}/api/${path}${request.nextUrl.search}`,
      {
        method: request.method,
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(10000),
        cache: 'no-store',
      },
    );
    const data = await response.json();
    return NextResponse.json(
      response.status >= 500
        ? { message: 'Service temporarily unavailable. Please retry.' }
        : data,
      { status: response.status, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { message: 'Unable to reach the service. Please retry.' },
      { status: 503 },
    );
  }
}
export const GET = forward;
export const POST = forward;
