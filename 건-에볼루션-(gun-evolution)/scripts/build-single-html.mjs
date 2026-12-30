import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { transform } from 'esbuild';

export async function buildSingleHtml(rootDir = process.cwd()) {
  const distDir = path.resolve(rootDir, 'dist');
  const htmlPath = path.resolve(distDir, 'index.html');
  if (!fs.existsSync(htmlPath)) {
    throw new Error('dist/index.html not found. Run vite build first.');
  }

  let html = fs.readFileSync(htmlPath, 'utf8');

  // Collect and inline all Vite stylesheet links
  const cssChunks = [];
  html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>\s*/gi, (_m, href) => {
    const rel = href.replace(/^\//, '');
    const filePath = path.resolve(distDir, rel);
    if (fs.existsSync(filePath)) {
      cssChunks.push(fs.readFileSync(filePath, 'utf8'));
    }
    return '';
  });

  // Collect and inline all Vite module scripts as classic IIFE for 100% file:// compatibility
  const jsChunks = [];
  html = html.replace(/<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*><\/script>\s*/gi, (_m, src) => {
    const rel = src.replace(/^\//, '');
    const filePath = path.resolve(distDir, rel);
    if (fs.existsSync(filePath)) {
      jsChunks.push(fs.readFileSync(filePath, 'utf8'));
    }
    return '';
  });

  // Use compact 192px icon once (avoid duplicating megabytes of base64 across multiple tags)
  const iconCandidates = [
    path.resolve(rootDir, 'public/icon-192.png'),
    path.resolve(rootDir, 'public/favicon.png'),
    path.resolve(rootDir, 'public/app-icon.png'),
  ];
  const iconFile = iconCandidates.find((p) => fs.existsSync(p));
  let iconDataUri = '';
  if (iconFile) {
    iconDataUri = `data:image/png;base64,${fs.readFileSync(iconFile).toString('base64')}`;
  }

  // Strip external icon, manifest, service-worker registration, and og/twitter image links so the single HTML has zero external dependencies
  html = html.replace(/<link\b[^>]*rel=["'](?:manifest|icon|apple-touch-icon)["'][^>]*>\s*/gi, '');
  html = html.replace(/<script\b[^>]*id=["']vite-plugin-pwa:register-sw["'][^>]*><\/script>\s*/gi, '');
  html = html.replace(/<meta\b[^>]*(?:property=["']og:image["']|name=["']twitter:image["'])[^>]*>\s*/gi, '');

  if (iconDataUri) {
    html = html.replace('</head>', `  <link rel="icon" type="image/png" href="${iconDataUri}" />\n  </head>`);
  }

  const combinedCss = cssChunks.join('\n').replace(/<\/style/gi, '<\\/style');
  if (combinedCss) {
    html = html.replace('</head>', `  <style>\n${combinedCss}\n  </style>\n  </head>`);
  }

  let envApiUrl = '';
  for (const rawCandidate of [process.env.VITE_API_BASE_URL, process.env.APP_URL]) {
    if (typeof rawCandidate !== 'string') continue;
    const trimmed = rawCandidate.trim().replace(/\/+$/, '');
    if (!trimmed || trimmed === 'MY_APP_URL') continue;
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        (host === 'localhost' || host === '::1' || host.includes('.'))
      ) {
        envApiUrl = parsed.toString().replace(/\/+$/, '');
        break;
      }
    } catch {
      // ignore invalid URL
    }
  }

  let combinedJs = jsChunks.join('\n');
  const transformed = await transform(combinedJs, {
    loader: 'js',
    format: 'iife',
    target: 'es2020',
    minify: true,
    define: {
      'import.meta.url': '""',
      'import.meta.env': '{}',
    },
  });
  combinedJs = transformed.code.replace(/<\/script/gi, '<\\/script');

  const envBootScript = envApiUrl
    ? `<script>window.__GUN_EVO_ENV_API__=${JSON.stringify(envApiUrl).replace(/</g, '\\u003c')};</script>\n`
    : '';
  const iconBootScript = iconDataUri
    ? `<script>(function(){var l=document.querySelector('link[rel="icon"]');if(l)window.__GUN_EVO_ICON__=l.getAttribute('href')||'';})();</script>\n`
    : '';
  html = html.replace(
    '</body>',
    `${envBootScript}${iconBootScript}<script>\n${combinedJs}\n</script>\n  </body>`
  );

  const outDir = path.resolve(rootDir, 'dist-single');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.resolve(outDir, 'GunEvolution.html');
  fs.writeFileSync(outPath, html, 'utf8');
  return outPath;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  buildSingleHtml()
    .then((outPath) => {
      const kb = Math.round(fs.statSync(outPath).size / 1024);
      console.log(`Built single-file HTML: ${outPath} (${kb} KB)`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
