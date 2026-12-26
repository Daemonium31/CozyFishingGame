/** Folds the script and styles into index.html, so the whole game is one file that can be opened or hosted anywhere. */
const oneFile = {
  name: 'one-file', enforce: 'post',
  generateBundle(_, bundle) {
    const html = bundle['index.html'];
    for (const [name, file] of Object.entries(bundle)) {
      if (file === html) continue;
      const css = name.endsWith('.css'), code = String(css ? file.source : file.code).replaceAll('</script', '<\\/script');
      const tag = css ? /<link rel="stylesheet"[^>]*>/ : /<script type="module"[^>]*><\/script>/;
      if (!tag.test(html.source)) throw new Error(`No tag to inline ${name} into`);
      html.source = html.source.replace(tag, () => (css ? `<style>${code}</style>` : ''));
      if (!css) html.source = html.source.replace('</body>', () => `<script type="module">${code}</script>\n</body>`);
      delete bundle[name];
    }
  },
};
export default {
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [oneFile],
  build: { target: 'es2022', modulePreload: false, chunkSizeWarningLimit: 4000 },
};
