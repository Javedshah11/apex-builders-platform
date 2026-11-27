import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { boundedBody } from '@/lib/request-body';

const allowed = {
  GET: [
    /^admin\/security(?:\/privacy)?$/,
    /^admin\/projects\/[a-f0-9-]{36}\/visualization$/,
    /^admin\/crm\/(?:summary|options|leads|activities|followups|appointments|reports|notifications)$/,
    /^admin\/crm\/leads\/[a-f0-9-]{36}$/,
    /^auth\/session$/,
    /^admin\/(summary|staff|audit|settings|inventory)$/,
    /^admin\/projects(?:\/[a-f0-9-]{36}(?:\/units|\/progress\/[a-f0-9-]{36}\/history|\/media\/[a-f0-9-]{36}\/file)?)?$/,
  ],
  POST: [
    /^auth\/(?:mfa\/(?:verify|setup|confirm)|recovery\/(?:request|complete))$/,
    /^admin\/security\/(?:enroll|confirm|codes|password|email|privacy(?:\/(?:policy|holds)|\/[a-f0-9-]{36}\/(?:review|execute))?|assistance(?:\/[a-f0-9-]{36}\/review)?)$/,
    /^admin\/projects\/[a-f0-9-]{36}\/(?:visualization|visual-floors|panoramas)$/,
    /^admin\/crm\/leads(?:\/bulk|\/[a-f0-9-]{36}\/(?:stage|assignment|activities|followups))?$/,
    /^admin\/crm\/appointments(?:\/[a-f0-9-]{36}\/(?:schedule|state))?$/,
    /^admin\/crm\/followups\/[a-f0-9-]{36}\/(?:state|reschedule)$/,
    /^admin\/crm\/notifications\/[a-f0-9-]{36}\/read$/,
    /^admin\/crm\/loss-reasons$/,
    /^auth\/(login|logout|rotate)$/,
    /^admin\/staff$/,
    /^admin\/staff\/[a-f0-9-]{36}\/revoke$/,
    /^admin\/projects(?:\/[a-f0-9-]{36}\/(?:publication|assignments|buildings|units|units\/bulk|amenities|plans|media\/upload|progress))?$/,
  ],
  PATCH: [
    /^admin\/projects\/[a-f0-9-]{36}\/(?:visual-floors|panoramas)\/[a-f0-9-]{36}$/,
    /^admin\/crm\/(?:settings|leads\/[a-f0-9-]{36}|loss-reasons\/[a-f0-9-]{36})$/,
    /^admin\/settings$/,
    /^admin\/staff\/[a-f0-9-]{36}$/,
    /^admin\/projects\/[a-f0-9-]{36}(?:\/(?:buildings|units|amenities|plans|media|progress)\/[a-f0-9-]{36})?$/,
  ],
  DELETE: [
    /^admin\/projects\/[a-f0-9-]{36}\/(?:buildings|units|amenities|plans|media)\/[a-f0-9-]{36}$/,
  ],
};
async function forward(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const path = (await params).path.join('/');
  const patterns = allowed[request.method as keyof typeof allowed];
  if (!patterns?.some((pattern) => pattern.test(path)))
    return NextResponse.json({ message: 'Not found' }, { status: 404 });
  if (request.method !== 'GET') {
    try {
      const origin = new URL(request.headers.get('origin') ?? '');
      if (
        !['http:', 'https:'].includes(origin.protocol) ||
        origin.host !== request.headers.get('host')
      )
        throw new Error();
    } catch {
      return NextResponse.json(
        { message: 'Invalid request origin' },
        { status: 403 },
      );
    }
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      return NextResponse.json({ message: 'JSON required' }, { status: 415 });
  }
  const bodyLimit = path.endsWith('/media/upload')
    ? 8500000
    : path.endsWith('/visualization')
      ? 120000
      : 35000;
  let body: string | undefined;
  try {
    body =
      request.method === 'GET'
        ? undefined
        : await boundedBody(
            request,
            path.endsWith('/media/upload') ? bodyLimit : bodyLimit * 4,
          );
  } catch {
    return NextResponse.json({ message: 'Request too large' }, { status: 413 });
  }
  if (body && body.length > bodyLimit)
    return NextResponse.json({ message: 'Request too large' }, { status: 413 });
  const cookie = [
    'apex_staff',
    '__Host-apex_staff',
    'apex_challenge',
    '__Host-apex_challenge',
  ]
    .flatMap((name) => {
      const value = request.cookies.get(name)?.value;
      return value && /^[a-f0-9]{64}$/.test(value) ? [`${name}=${value}`] : [];
    })
    .join('; ');
  try {
    const response = await fetch(
      `${process.env.API_URL ?? 'http://127.0.0.1:4000'}/api/${path}${request.nextUrl.search}`,
      {
        method: request.method,
        headers: {
          'Content-Type': 'application/json',
          cookie,
          ...(path.startsWith('admin/crm/') &&
          request.headers.get('x-crm-search')
            ? { 'x-crm-search': request.headers.get('x-crm-search')! }
            : {}),
          ...(request.headers.get('origin')
            ? { origin: request.headers.get('origin')! }
            : {}),
          ...(request.headers.get('x-csrf-token')
            ? { 'x-csrf-token': request.headers.get('x-csrf-token')! }
            : {}),
        },
        body,
        cache: 'no-store',
        signal: AbortSignal.timeout(30000),
      },
    );
    if (response.ok && path.endsWith('/file'))
      return new NextResponse(await response.arrayBuffer(), {
        headers: {
          'Content-Type':
            response.headers.get('content-type') ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
          'Content-Disposition': 'attachment',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    const data = await response.json();
    if (
      response.ok &&
      request.method !== 'GET' &&
      path.startsWith('admin/projects')
    )
      revalidateTag('portfolio', { expire: 0 });
    const result = NextResponse.json(
      response.status >= 500
        ? { message: 'Administration service temporarily unavailable' }
        : data,
      { status: response.status, headers: { 'Cache-Control': 'no-store' } },
    );
    for (const value of response.headers.getSetCookie())
      result.headers.append('Set-Cookie', value);
    return result;
  } catch {
    return NextResponse.json(
      { message: 'Administration service temporarily unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
