import type { StoreSnapshot } from '../types';

const DRIVE_BACKUP_NAME = 'artho-auto-backup.json';
const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveBackupMeta {
  fileId: string;
  name: string;
  modifiedTime: string;
  sizeBytes: number;
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    throw new Error('DRIVE_AUTH_EXPIRED');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `Google Drive request failed (${res.status})`);
  }
  return res;
}

export async function findDriveBackup(accessToken: string): Promise<DriveBackupMeta | null> {
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name='${DRIVE_BACKUP_NAME}' and trashed=false`,
    fields: 'files(id,name,modifiedTime,size)',
    pageSize: '5',
  });
  const res = await driveFetch(`${DRIVE_FILES_URL}?${params.toString()}`, accessToken);
  const body = (await res.json()) as {
    files?: Array<{ id?: string; name?: string; modifiedTime?: string; size?: string }>;
  };
  const file = body.files?.[0];
  if (!file?.id) return null;
  return {
    fileId: file.id,
    name: file.name ?? DRIVE_BACKUP_NAME,
    modifiedTime: file.modifiedTime ?? new Date().toISOString(),
    sizeBytes: Number(file.size ?? 0),
  };
}

export async function uploadDriveBackup(
  accessToken: string,
  snapshot: StoreSnapshot,
  existingFileId?: string | null
): Promise<DriveBackupMeta> {
  const payload = JSON.stringify({
    app: 'Wafir Expense Tracker',
    version: 1,
    backedUpAt: new Date().toISOString(),
    snapshot,
  });

  if (existingFileId) {
    const res = await driveFetch(
      `${DRIVE_UPLOAD_URL}/${encodeURIComponent(existingFileId)}?uploadType=media&fields=id,name,modifiedTime,size`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      }
    );
    const updated = (await res.json()) as {
      id: string;
      name: string;
      modifiedTime: string;
      size?: string;
    };
    return {
      fileId: updated.id,
      name: updated.name ?? DRIVE_BACKUP_NAME,
      modifiedTime: updated.modifiedTime ?? new Date().toISOString(),
      sizeBytes: Number(updated.size ?? payload.length),
    };
  }

  const boundary = 'artho_drive_boundary_7f9a2b';
  const metadata = JSON.stringify({
    name: DRIVE_BACKUP_NAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  });

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    payload,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await driveFetch(
    `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,name,modifiedTime,size`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipartBody,
    }
  );
  const created = (await res.json()) as {
    id: string;
    name: string;
    modifiedTime: string;
    size?: string;
  };
  return {
    fileId: created.id,
    name: created.name ?? DRIVE_BACKUP_NAME,
    modifiedTime: created.modifiedTime ?? new Date().toISOString(),
    sizeBytes: Number(created.size ?? payload.length),
  };
}

export async function downloadDriveBackup(
  accessToken: string,
  fileId: string
): Promise<Partial<StoreSnapshot>> {
  const res = await driveFetch(
    `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  const parsed = (await res.json()) as { snapshot?: Partial<StoreSnapshot> } & Partial<StoreSnapshot>;
  if (parsed.snapshot && typeof parsed.snapshot === 'object') {
    return parsed.snapshot;
  }
  return parsed;
}

export async function deleteDriveBackup(accessToken: string, fileId: string): Promise<void> {
  await driveFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}`, accessToken, {
    method: 'DELETE',
  });
}
