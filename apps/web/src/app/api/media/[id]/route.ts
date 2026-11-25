import { NextResponse } from 'next/server';
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/.test(id))
    return new NextResponse(null, { status: 404 });
  try {
    const result = await fetch(
      `${process.env.API_URL ?? 'http://127.0.0.1:4000'}/api/media/${id}`,
      { cache: 'no-store', signal: AbortSignal.timeout(15000) },
    );
    if (!result.ok) return new NextResponse(null, { status: 404 });
    const mime =
      result.headers.get('content-type') ?? 'application/octet-stream';
    return new NextResponse(await result.arrayBuffer(), {
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
        ...(mime.startsWith('application/pdf')
          ? {
              'Content-Disposition': 'attachment; filename="apex-document.pdf"',
            }
          : {}),
      },
    });
  } catch {
    return new NextResponse(null, { status: 503 });
  }
}
