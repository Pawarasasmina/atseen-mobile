const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

test('profile covers prefer posters and use silent paused frames for videos without working posters', async () => {
  let active = true, allocations = 0, plays = 0, releases = 0;
  const native = { ActivityIndicator: 'Spinner', Image: 'Image', View: 'View', AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'android' }, StyleSheet: { create: x => x, absoluteFill: {} } };
  const mockRequire = id => {
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    if (id === 'react-native') return native;
    if (id === '@expo/vector-icons') return { Feather: 'Icon' };
    if (id.endsWith('/RetainedTabs')) return { useScreenActive: () => active };
    if (id.endsWith('/theme')) return { colors: {} };
    if (id.endsWith('/api')) return { resolveMediaUrl: uri => uri, api: {} };
    if (id.endsWith('/profileCover')) return {
      isProfileVideo: media => media?.mediaType === 'VIDEO',
      profileCoverSources: media => media?.url ? [media.url] : [], profileCoverMedia: x => x,
    };
    if (id === 'expo-video') return {
      VideoView: 'Video',
      useVideoPlayer: () => {
        const [player] = React.useState(() => { allocations++; return {
          status: 'readyToPlay', duration: 10, pause() {}, play() { plays++; }, addListener: () => ({ remove() {} }),
        }; });
        React.useEffect(() => () => { releases++; }, []);
        return player;
      },
    };
    throw new Error(`Unexpected import: ${id}`);
  };
  const source = fs.readFileSync(path.join(__dirname, '../src/components/profile/ProfilePublicationCover.tsx'), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', js)(mockRequire, mod, mod.exports);
  const Cover = mod.exports.ProfilePublicationCover;
  const media = { mediaType: 'VIDEO', url: 'https://example.test/clip.mp4', posterUrl: 'https://example.test/poster.jpg' };
  let tree;
  try {
    await act(async () => { tree = create(React.createElement(Cover, { media })); });
    assert.equal(tree.root.findByType('Image').props.source.uri, media.posterUrl);
    assert.equal(allocations, 0, 'a video tile with a poster needs no native player');
    await act(async () => tree.root.findByType('Image').props.onError());
    assert.equal(allocations, 1, 'failed poster must fall back to a video frame');
    assert.equal(tree.root.findAllByType('Video').length, 1);
    assert.equal(plays, 0, 'a thumbnail must not autoplay');
    active = false;
    await act(async () => tree.update(React.createElement(Cover, { media })));
    assert.equal(tree.root.findAllByType('Video').length, 0);
    assert.equal(releases, 1, 'video frame player is released when leaving the profile');
    active = true;
    await act(async () => tree.update(React.createElement(Cover, { media: { ...media, posterUrl: 'https://example.test/new.jpg' } })));
    assert.equal(tree.root.findByType('Image').props.source.uri, 'https://example.test/new.jpg');
    assert.equal(allocations, 1, 'a changed poster needs no additional video player');
    await act(async () => tree.update(React.createElement(Cover, { media: { mediaType: 'VIDEO', url: media.url } })));
    assert.equal(tree.root.findAllByType('Video').length, 1);
    assert.equal(allocations, 2, 'a clip without a poster renders its video frame');
  } finally { if (tree) await act(async () => tree.unmount()); }
});
