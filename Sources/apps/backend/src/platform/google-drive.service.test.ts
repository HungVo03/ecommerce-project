import assert from 'node:assert/strict';
import test from 'node:test';
import { GoogleDriveService } from './google-drive.service';

test('GoogleDriveService: formats direct view URL correctly', () => {
  const service = new GoogleDriveService();
  const directUrl = service.getDirectViewUrl('test_file_id_123');
  assert.equal(directUrl, 'https://lh3.googleusercontent.com/d/test_file_id_123');
});

test('GoogleDriveService: fallback mode succeeds without credentials', async () => {
  const saved = { ...process.env };
  delete process.env.GOOGLE_DRIVE_CLIENT_ID;
  delete process.env.GOOGLE_DRIVE_CLIENT_SECRET;
  delete process.env.GOOGLE_DRIVE_REFRESH_TOKEN;
  delete process.env.GOOGLE_DRIVE_SERVICE_ACCOUNT_KEY;
  try {
    const service = new GoogleDriveService();
    const dummyBuffer = Buffer.from('fake-image-bytes');
    const result = await service.uploadFile({
      fileName: 'cung_tea_hero.webp',
      contentType: 'image/webp',
      buffer: dummyBuffer,
    });

    assert.ok(result.fileId);
    assert.equal(result.fileName, 'cung_tea_hero.webp');
    assert.equal(result.publicUrl, `https://lh3.googleusercontent.com/d/${result.fileId}`);
    assert.ok(result.webViewLink.includes(result.fileId));
  } finally {
    Object.assign(process.env, saved);
  }
});

test('GoogleDriveService: rejects invalid file or empty buffer', async () => {
  const service = new GoogleDriveService();
  await assert.rejects(
    service.uploadFile({
      fileName: '',
      contentType: 'image/webp',
      buffer: Buffer.from('data'),
    }),
    /Tên tệp không hợp lệ/
  );

  await assert.rejects(
    service.uploadFile({
      fileName: 'test.webp',
      contentType: 'image/webp',
      buffer: Buffer.alloc(0),
    }),
    /Dữ liệu tệp rỗng/
  );

  await assert.rejects(
    service.uploadFile({
      fileName: 'bad.exe',
      contentType: 'application/x-msdownload',
      buffer: Buffer.from('bytes'),
    }),
    /Định dạng tệp không được hỗ trợ/
  );
});
