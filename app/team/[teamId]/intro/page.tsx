import { readdir, readFile, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type TeamLink = {
  title: string;
  url: string;
};

type TeamIntroData = {
  images: string[];
  links: TeamLink[];
  markdown: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseImages(value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new Error('data.json 的 img 欄位必須是字串陣列。');
  }

  return value.flatMap((item) => {
    if (typeof item !== 'string') {
      throw new Error('data.json 的 img 欄位只能包含字串路徑。');
    }

    const imagePath = item.trim().replace(/\\/g, '/');
    if (!imagePath || imagePath === 'img/') return [];

    const segments = imagePath.split('/');
    if (
      segments[0] !== 'img'
      || segments.length < 2
      || segments.some((segment) => !segment || segment === '.' || segment === '..')
    ) {
      throw new Error(`無效的隊伍圖片路徑：${item}`);
    }

    return [imagePath];
  });
}

function parseLinks(value: unknown): TeamLink[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new Error('data.json 的 link 欄位必須是物件陣列。');
  }

  return value.flatMap((item) => {
    if (!isRecord(item)) {
      throw new Error('data.json 的 link 項目必須是包含 title 和 url 的物件。');
    }

    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const url = typeof item.url === 'string' ? item.url.trim() : '';
    if (!title || !url) return [];

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      throw new Error(`無效的隊伍連結網址：${url}`);
    }

    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error(`隊伍連結只支援 HTTP 或 HTTPS：${url}`);
    }

    return [{ title, url: parsedUrl.toString() }];
  });
}

async function getTeamIntro(teamId: string): Promise<TeamIntroData> {
  if (!/^\d+$/.test(teamId)) notFound();

  const teamDirectory = join(process.cwd(), 'app', 'team-data', teamId);
  let markdown: string;
  let rawData: string;

  try {
    [markdown, rawData] = await Promise.all([
      readFile(join(teamDirectory, 'index.md'), 'utf8'),
      readFile(join(teamDirectory, 'data.json'), 'utf8'),
    ]);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      notFound();
    }
    throw error;
  }

  let parsedData: unknown;
  try {
    parsedData = JSON.parse(rawData);
  } catch (error) {
    throw new Error(`隊伍 ${teamId} 的 data.json 格式錯誤。`, { cause: error });
  }

  if (!isRecord(parsedData)) {
    throw new Error(`隊伍 ${teamId} 的 data.json 必須是 JSON 物件。`);
  }

  const images = parseImages(parsedData.img);
  await Promise.all(images.map(async (imagePath) => {
    const imageFile = resolve(teamDirectory, imagePath);
    const relativePath = relative(teamDirectory, imageFile);
    if (
      relativePath === '..'
      || relativePath.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`)
      || isAbsolute(relativePath)
    ) {
      throw new Error(`隊伍圖片路徑超出資料夾範圍：${imagePath}`);
    }

    const imageInfo = await stat(imageFile);
    if (!imageInfo.isFile()) {
      throw new Error(`隊伍圖片不是檔案：${imagePath}`);
    }
  }));

  return {
    markdown,
    images,
    links: parseLinks(parsedData.link),
  };
}

export async function generateStaticParams() {
  const teamDataDirectory = join(process.cwd(), 'app', 'team-data');
  const entries = await readdir(teamDataDirectory, { withFileTypes: true });

  return entries
    .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
    .map((entry) => ({ teamId: entry.name }));
}

export default async function TeamIntroPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;
  const { markdown, images, links } = await getTeamIntro(teamId);

  return (
    <main className="team-intro-page">
      <div className="team-intro-marquee" aria-label="南科 FRC 隊伍介紹">
        <span>TEAM STORIES · BUILD TOGETHER · TEAM STORIES · BUILD TOGETHER ·</span>
      </div>

      <div className="team-intro-shell">
        <nav className="team-intro-nav" aria-label="隊伍頁面導覽">
          <Link className="team-intro-brand" href="/">
            <span className="team-intro-brand-mark">N</span>
            <span>NKS <small>ROBOTICS</small></span>
          </Link>
          <div className="team-intro-nav-actions">
            <Link className="team-intro-pill" href={`/team/${teamId}`}>隊伍數據</Link>
            <Link className="team-intro-pill team-intro-pill-dark" href="/">賽事總覽</Link>
          </div>
        </nav>

        <section className="team-intro-hero" aria-labelledby="team-intro-title">
          <div className="team-intro-hero-copy">
            <p className="team-intro-eyebrow"><span /> FRC TEAM PROFILE · {teamId}</p>
            <h1 id="team-intro-title">
              <span>MEET THE TEAM</span>
              <strong>{teamId}</strong>
            </h1>
            <p className="team-intro-tagline">每一支隊伍，都有自己的故事。</p>
            <Link className="team-intro-hero-link" href={`/team/${teamId}`}>
              查看隊伍賽事資料 <span aria-hidden="true">↗</span>
            </Link>
          </div>

          <div className="team-intro-hero-art" aria-hidden="true">
            <span className="team-intro-ribbon" />
            <span className="team-intro-sticker team-intro-sticker-gear">⚙</span>
            <span className="team-intro-sticker team-intro-sticker-star">✦</span>
            <span className="team-intro-sticker team-intro-sticker-bolt">↯</span>
            <span className="team-intro-art-caption">DESIGN<br />· BUILD ·<br />COMPETE</span>
          </div>
        </section>

        <section className="team-intro-story" aria-labelledby="team-intro-story-title">
          <div className="team-intro-section-heading">
            <p className="team-intro-eyebrow">OUR STORY</p>
            <span className="team-intro-section-sticker" aria-hidden="true">✳</span>
          </div>
          <article className="team-intro-markdown" id="team-intro-story-title">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                img({ src, alt }) {
                  if (typeof src !== 'string' || !src) return null;

                  const imageSrc = /^(https?:|data:|\/)/i.test(src)
                    ? src
                    : `/team-data/${teamId}/${src.replace(/^\.\/+/, '').split('/').map(encodeURIComponent).join('/')}`;

                  return (
                    <Image
                      className="team-intro-markdown-image"
                      src={imageSrc}
                      alt={alt ?? ''}
                      width={1200}
                      height={900}
                      unoptimized
                    />
                  );
                },
              }}
            >
              {markdown}
            </ReactMarkdown>
          </article>
        </section>

        {images.length > 0 && (
          <section className="team-intro-gallery-section" aria-labelledby="team-intro-gallery-title">
            <div className="team-intro-section-heading">
              <div>
                <p className="team-intro-eyebrow">FIELD NOTES</p>
                <h2 id="team-intro-gallery-title">照片與作品</h2>
              </div>
              <span className="team-intro-gallery-count">{String(images.length).padStart(2, '0')} PHOTOS</span>
            </div>
            <div className="team-intro-gallery">
              {images.map((imagePath) => {
                const imageUrl = `/team-data/${teamId}/${imagePath
                  .split('/')
                  .map((segment) => encodeURIComponent(segment))
                  .join('/')}`;
                const fileName = imagePath.split('/').at(-1) ?? `Team ${teamId} photo`;
                const alt = fileName.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ');

                return (
                  <figure className="team-intro-image-card" key={imagePath}>
                    <div className="team-intro-image-frame">
                      <Image
                        src={imageUrl}
                        alt={alt}
                        fill
                        sizes="(max-width: 720px) 100vw, (max-width: 1100px) 50vw, 33vw"
                        unoptimized
                      />
                    </div>
                  </figure>
                );
              })}
            </div>
          </section>
        )}

        {links.length > 0 && (
          <section className="team-intro-links-section" aria-labelledby="team-intro-links-title">
            <div className="team-intro-section-heading">
              <div>
                <p className="team-intro-eyebrow">AROUND THE WEB</p>
                <h2 id="team-intro-links-title">認識我們更多</h2>
              </div>
              <span className="team-intro-link-sticker" aria-hidden="true">↗</span>
            </div>
            <div className="team-intro-links">
              {links.map((link, index) => (
                <a
                  className="team-intro-link-card"
                  href={link.url}
                  key={`${link.url}-${index}`}
                  rel="noreferrer"
                  target="_blank"
                >
                  <span className="team-intro-link-index">0{index + 1}</span>
                  <strong>{link.title}</strong>
                  <span className="team-intro-link-arrow" aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
          </section>
        )}

        <footer className="team-intro-footer">
          <span>NKS · FRC TEAM INTRODUCTIONS</span>
          <Link href={`/team/${teamId}`}>← 返回隊伍資料</Link>
        </footer>
      </div>
    </main>
  );
}
