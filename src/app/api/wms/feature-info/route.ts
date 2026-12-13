import { NextRequest, NextResponse } from 'next/server';

const WMS_URL = 'https://vsi.esdm.go.id/data/api/public/geohazard/map-layer/wms';
const LAYER_NAME_REGEX = /^[a-zA-Z0-9_]+:[a-zA-Z0-9_-]+$/;

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const layers = sp.get('layers') || '';
  const bbox = sp.get('bbox') || '';
  const width = sp.get('width') || '256';
  const height = sp.get('height') || '256';
  const srs = sp.get('srs') || 'EPSG:3857';
  const x = sp.get('x') || sp.get('i') || '128';
  const y = sp.get('y') || sp.get('j') || '128';

  if (!LAYER_NAME_REGEX.test(layers) || !bbox) {
    return NextResponse.json({ error: 'Parameter layers atau bbox tidak valid.' }, { status: 400 });
  }

  const target = new URL(WMS_URL);
  target.searchParams.set('service', 'WMS');
  target.searchParams.set('version', '1.1.1');
  target.searchParams.set('request', 'GetFeatureInfo');
  target.searchParams.set('layers', layers);
  target.searchParams.set('query_layers', layers);
  target.searchParams.set('styles', '');
  target.searchParams.set('format', 'image/png');
  target.searchParams.set('transparent', 'true');
  target.searchParams.set('tiled', 'true');
  target.searchParams.set('srs', srs);
  target.searchParams.set('bbox', bbox);
  target.searchParams.set('width', width);
  target.searchParams.set('height', height);
  target.searchParams.set('x', x);
  target.searchParams.set('y', y);
  target.searchParams.set('info_format', 'application/json');

  try {
    const res = await fetch(target.toString(), {
      headers: { Accept: 'application/json, text/plain, */*' },
      cache: 'no-store',
    });

    const contentType = res.headers.get('content-type') || '';
    const bodyText = await res.text();

    if (!res.ok) {
      return NextResponse.json(
        { error: `WMS GetFeatureInfo mengembalikan HTTP ${res.status}.`, features: [] },
        { status: res.status }
      );
    }

    if (contentType.includes('application/json')) {
      try {
        const json = JSON.parse(bodyText);
        return NextResponse.json({
          source: 'MAGMA Indonesia, PVMBG',
          layer: layers,
          fetchedAt: new Date().toISOString(),
          raw: json,
        });
      } catch {
        // fall through to text
      }
    }

    return NextResponse.json({
      source: 'MAGMA Indonesia, PVMBG',
      layer: layers,
      fetchedAt: new Date().toISOString(),
      text: bodyText.slice(0, 2000),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menghubungi layanan WMS MAGMA.';
    return NextResponse.json({ error: message, features: [] }, { status: 502 });
  }
}

