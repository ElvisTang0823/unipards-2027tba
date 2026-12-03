import { readFile } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve } from 'node:path';

const imageContentTypes: Record<string, string> = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ teamId: string; assetPath: string[] }> },
) {
  const { teamId, assetPath } = await params;
  if (!/^\d+$/.test(teamId) || assetPath[0] !== 'img') {
    return new Response(null, { status: 404 });
  }

  const extension = extname(assetPath.at(-1) ?? '').toLowerCase();
  const contentType = imageContentTypes[extension];
  if (!contentType || assetPath.some((segment) => !segment || segment === '.' || segment === '..')) {
    return new Response(null, { status: 404 });
  }

  const teamDirectory = resolve(process.cwd(), 'app', 'team-data', teamId);
  const imageFile = resolve(teamDirectory, ...assetPath);
  const relativePath = relative(teamDirectory, imageFile);
  if (
    relativePath === '..'
    || relativePath.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`)
    || isAbsolute(relativePath)
  ) {
    return new Response(null, { status: 404 });
  }

  let image: Buffer;
  try {
    image = await readFile(imageFile);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return new Response(null, { status: 404 });
    }
    throw error;
  }

  return new Response(new Uint8Array(image), {
    headers: {
      'Cache-Control': 'public, max-age=3600',
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
