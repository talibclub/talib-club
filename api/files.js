import storage from './_drive-storage.js';
import file from './_drive-file.js';
import legacyPdf from './_legacy-pdf.js';
import coverSource from './_cover-source.js';
import appVersion from './_app-version.js';
import widgetFeed from './_widget-feed.js';
import downloadApk from './_download-apk.js';
import ytSearch from './_yt-search.js';

// Consolidated endpoint keeps the deployment within the free host's function
// count (12 max on Vercel Hobby); auxiliary endpoints share this function.
export default function handler(req, res) {
  const mode = req.query?.mode;
  if (mode === 'storage') return storage(req, res);
  if (mode === 'legacy') return legacyPdf(req, res);
  if (mode === 'cover') return coverSource(req, res);
  if (mode === 'app-version') return appVersion(req, res);
  if (mode === 'widget-feed') return widgetFeed(req, res);
  if (mode === 'download-apk') return downloadApk(req, res);
  if (mode === 'yt-search') return ytSearch(req, res);
  return file(req, res);
}
