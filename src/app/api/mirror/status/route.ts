import { NextResponse } from 'next/server';
import { db } from '../../../../../server/db';
import { verifyFirebaseIdToken } from '../../../../../server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  let authUser;
  try {
    authUser = await verifyFirebaseIdToken(authHeader.slice(7).trim());
  } catch {
    return NextResponse.json({ error: 'Invalid or expired authentication token' }, { status: 401 });
  }

  try {
    await db.init();
    const mongoConfigured = db.isMongoConfigured() && db.getBackend() === 'mongodb';
    if (!mongoConfigured) {
      return NextResponse.json({
        mongoConfigured: false,
        backend: db.getBackend(),
        synced: false,
        updatedAt: null,
        sizeBytes: 0,
        counts: null,
      });
    }

    const meta = await db.getCloudBackupMeta(authUser.uid);
    return NextResponse.json({
      mongoConfigured: true,
      backend: db.getBackend(),
      synced: Boolean(meta),
      updatedAt: meta?.updatedAt ?? null,
      sizeBytes: meta?.sizeBytes ?? 0,
      counts: meta?.counts ?? null,
    });
  } catch {
    return NextResponse.json({
      mongoConfigured: false,
      backend: 'local-json',
      synced: false,
      updatedAt: null,
      sizeBytes: 0,
      counts: null,
    });
  }
}
