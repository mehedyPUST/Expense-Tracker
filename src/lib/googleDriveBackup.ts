import type { StoreSnapshot } from '../types';

export const BACKUP_FILENAME = 'artho-backup.json';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const FILE_ID_RE = /^[a-zA-Z0-9_-]{6,128}$/;

export interface DriveBackupMeta {
  id: string;
  name: string;
  modifiedTime: string;
  sizeBytes: number;
}

export class DriveAuthError extends Error {
  constructor(message = 'Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

function assertValidFileId(fileId: string): string {
  if (!FILE_ID_RE.test(fileId)) {
    throw new Error('Invalid Google Drive file identifier');
  }
  return encodeURIComponent(fileId);
}

async function handleDriveResponse(res: Response): Promise<Response> {
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    let detail = `Google Drive request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) detail = body.error.message;
    } catch {
      // ignore non-json body
    }
    throw new Error(detail);
  }
  return res;
}

export async function findDriveBackup(
  accessToken: string
): Promise<DriveBackupMeta | null> {
  const query = encodeURIComponent(
    `name = '${BACKUP_FILENAME}' and trashed = false`
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,size)');
  const url = `${DRIVE_FILES_API}?q=${query}&spaces=drive&orderBy=modifiedTime%20desc&pageSize=5&fields=${fields}`;

  const res = await handleDriveResponse(
    await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  );

  const data = (await res.json()) as {
    files?: Array<{
      id?: string;
      name?: string;
      modifiedTime?: string;
      size?: string;
    }>;
  };

  const file = data.files?.[0];
  if (!file?.id) return null;

  return {
    id: file.id,
    name: file.name ?? BACKUP_FILENAME,
    modifiedTime: file.modifiedTime ?? new Date().toISOString(),
    sizeBytes: Number(file.size ?? 0) || 0,
  };
}

export async function saveBackupToDrive(
  accessToken: string,
  snapshot: StoreSnapshot,
  existingFileId?: string | null
): Promise<DriveBackupMeta> {
  const payload = {
    ...snapshot,
    _backupMeta: {
      app: 'Artho Expense Tracker',
      version: 1,
      backedUpAt: new Date().toISOString(),
    },
  };
  const jsonContent = JSON.stringify(payload, null, 2);

  if (existingFileId) {
    const safeId = assertValidFileId(existingFileId);
    const url = `${DRIVE_UPLOAD_API}/${safeId}?uploadType=media&fields=id,name,modifiedTime,size`;
    const res = await handleDriveResponse(
      await fetch(url, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: jsonContent,
      })
    );
    const file = (await res.json()) as {
      id: string;
      name?: string;
      modifiedTime?: string;
      size?: string;
    };
    return {
      id: file.id,
      name: file.name ?? BACKUP_FILENAME,
      modifiedTime: file.modifiedTime ?? new Date().toISOString(),
      sizeBytes: Number(file.size ?? jsonContent.length) || jsonContent.length,
    };
  }

  const boundary = `artho_${Math.random().toString(36).slice(2, 12)}`;
  const metadata = JSON.stringify({
    name: BACKUP_FILENAME,
    mimeType: 'application/json',
    description: 'Artho Expense Tracker personal backup',
    appProperties: { app: 'artho-expense-tracker' },
  });

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const url = `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,modifiedTime,size`;
  const res = await handleDriveResponse(
    await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    })
  );

  const file = (await res.json()) as {
    id: string;
    name?: string;
    modifiedTime?: string;
    size?: string;
  };
  return {
    id: file.id,
    name: file.name ?? BACKUP_FILENAME,
    modifiedTime: file.modifiedTime ?? new Date().toISOString(),
    sizeBytes: Number(file.size ?? jsonContent.length) || jsonContent.length,
  };
}

export async function downloadDriveBackup(
  accessToken: string,
  fileId: string
): Promise<Partial<StoreSnapshot>> {
  const safeId = assertValidFileId(fileId);
  const res = await handleDriveResponse(
    await fetch(`${DRIVE_FILES_API}/${safeId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  );
  const parsed = (await res.json()) as Partial<StoreSnapshot>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) {
    throw new Error('The Drive backup file is invalid or corrupted');
  }
  return parsed;
}

export async function deleteDriveBackup(
  accessToken: string,
  fileId: string
): Promise<void> {
  const safeId = assertValidFileId(fileId);
  await handleDriveResponse(
    await fetch(`${DRIVE_FILES_API}/${safeId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  );
}
