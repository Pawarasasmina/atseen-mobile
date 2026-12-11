const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
const clone = value => JSON.parse(JSON.stringify(value));
function compile(file, mocks = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', js)(id => {
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    return mocks[id] || new Proxy({}, { get: (_, key) => String(key) });
  }, exports);
  return exports;
}
const creation = compile('utils/seenCreation.ts');
const editing = compile('services/seenEditing.ts', { '../utils/seenCreation': creation });
function native() {
  return { ...Object.fromEntries(['View', 'Text', 'TextInput', 'Pressable', 'Image', 'Modal', 'ScrollView', 'ActivityIndicator', 'KeyboardAvoidingView', 'RefreshControl', 'SafeAreaView'].map(name => [name, name])),
    StyleSheet: { create: x => x, absoluteFill: {} }, Platform: { OS: 'android' },
    Alert: { alert() {} }, DeviceEventEmitter: { emit() {}, addListener: () => ({ remove() {} }) },
  };
}
function memoryApi(publication) {
  let record = clone(publication); const calls = [];
  const bump = () => { record.statusVersion++; };
  const check = version => assert.equal(version, record.statusVersion, 'every mutation must use the current revision');
  const api = {
    listSeenCategories: async () => ({ categories: [{ name: 'Travel' }] }), listMySeries: async () => ({ items: [] }),
    getMyPublication: async () => ({ publication: clone(record) }),
    startSeenRevision: async (id, version) => { check(version); calls.push(['revision', id]); record.status = 'CHANGES_REQUESTED'; bump(); return { publication: clone(record) }; },
    updateSeenDraft: async (id, version, payload) => { check(version); calls.push(['metadata', clone(payload)]); Object.assign(record, payload); bump(); return { publication: clone(record) }; },
    deleteSeenChapter: async (_id, stable, version) => { check(version); calls.push(['delete', stable]); record.chapters = record.chapters.filter(item => item.stableChapterId !== stable); bump(); },
    updateSeenChapter: async (_id, stable, title, blocks, version, isPreview, worldBonus) => { check(version); calls.push(['update', stable]); const chapter = record.chapters.find(item => item.stableChapterId === stable); assert.ok(chapter, 'must update the actual stable ID'); Object.assign(chapter, { title, blocks: clone(blocks), isPreview, worldBonus }); bump(); return { chapter: clone(chapter) }; },
    addSeenChapter: async (_id, title, blocks, version, isPreview) => { check(version); const chapter = { stableChapterId: 'new-chapter', title, blocks: clone(blocks), isPreview }; record.chapters.push(chapter); bump(); calls.push(['add', chapter.stableChapterId]); return { chapter: clone(chapter) }; },
    reorderSeenChapters: async (_id, order, version) => { check(version); calls.push(['order', order]); record.chapters = order.map(id => record.chapters.find(item => item.stableChapterId === id)); bump(); },
    uploadSeenCover: async () => { throw new Error('Existing cover must not be re-uploaded'); },
    uploadSeenIntro: async () => { throw new Error('Existing voice must not be re-uploaded'); },
    uploadSeenBlock: async (_id, chapterId, blockId) => { calls.push(['upload', chapterId, blockId]); return { assetId: `uploaded-${blockId}`, secureUrl: 'https://media.test/new.jpg', mediaType: 'IMAGE', resourceType: 'image' }; },
    resubmitSeen: async (_id, version) => { check(version); record.status = 'PUBLISHED'; bump(); calls.push(['resubmit']); return { publication: clone(record) }; },
    submitSeen: async () => { throw new Error('Published edits use resubmit'); },
  };
  return { api, calls, read: () => clone(record), externalChange: () => bump() };
}
const media = { assetId: 'old-image', secureUrl: 'https://media.test/cover.jpg', mediaType: 'IMAGE', resourceType: 'image' };
const publication = { id: 'seen1', kind: 'SEEN', status: 'PUBLISHED', publishedVersion: 1, statusVersion: 3, title: 'Original title', summary: 'Original summary', category: 'Travel', coverMedia: media, visibility: 'LINK_ONLY', allowDownload: true, captionsEnabled: false, tags: ['travel'], pricing: { mode: 'ONE_TIME', starsAmount: 190 }, ownerWelcomeNote: 'Hello', chapters: [
  { stableChapterId: 'a', title: 'First', isPreview: true, blocks: [{ id: 'a-text', type: 'TEXT', text: 'Keep the preview' }] },
  { stableChapterId: 'b', title: 'Second', isPreview: false, blocks: [{ id: 'b-image', type: 'IMAGE', media }] },
] };

test('editing reorders/deletes by stable ID, preserves existing media, and uploads new media to the right chapter', async () => {
  const memory = memoryApi({ ...publication, chapters: [...publication.chapters, { stableChapterId: 'removed', title: 'Remove', blocks: [] }] });
  const chapters = editing.hydrateSeenChapters(publication).reverse();
  chapters[0].blocks.push({ id: 'new-image', type: 'IMAGE', asset: { uri: 'file://new.jpg', name: 'new.jpg', type: 'image/jpeg' } });
  const saved = [];
  await editing.syncSeenChapters({ api: memory.api, id: 'seen1', token: 'token', mode: 'ONE_TIME', chapters, normalize: blocks => blocks.map(({ asset, ...block }, order) => ({ ...block, order })), onSaved: (...args) => saved.push(args), onProgress() {} });
  assert.deepEqual(memory.read().chapters.map(item => item.stableChapterId), ['b', 'a']);
  assert.equal(memory.read().chapters[0].blocks[0].media.assetId, 'old-image');
  assert.equal(memory.read().chapters[0].blocks[1].media.assetId, 'uploaded-new-image');
  assert.equal(memory.read().chapters[1].blocks[0].text, 'Keep the preview');
  assert.ok(memory.calls.some(call => call[0] === 'upload' && call[1] === 'b'));
  assert.deepEqual(memory.calls.filter(call => call[0] === 'delete'), [['delete', 'removed']]);
  assert.ok(saved.some(([, , blocks]) => blocks.some(block => block.media?.assetId === 'uploaded-new-image' && !block.asset)));
});

function composerHarness(memory) {
  const { SeenComposer } = compile('components/SeenComposer.tsx', {
    'react-native': native(), 'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    '@expo/vector-icons': { Ionicons: 'Icon' }, 'expo-linear-gradient': { LinearGradient: 'Gradient' },
    'expo-audio': { useAudioRecorder: () => ({}), useAudioRecorderState: () => ({ isRecording: false }), useAudioPlayer: () => ({}), useAudioPlayerStatus: () => ({}), RecordingPresets: { HIGH_QUALITY: {} } },
    '../services/api': { api: memory.api }, '../services/seenEditing': editing,
    '../utils/seenCreation': creation, '../utils/richText': compile('utils/richText.ts'), '../theme': { colors: {} },
  });
  return SeenComposer;
}
test('published Seen opens in the creation UI, saves a revision, and publishes through resubmit without re-uploading media', async () => {
  const memory = memoryApi(publication), SeenComposer = composerHarness(memory); let tree, finished = 0;
  await act(async () => { tree = create(React.createElement(SeenComposer, { initialPublication: publication, accessToken: 'token', pricingMode: 'ONE_TIME', onBack() {}, onPublished: () => finished++ })); });
  try {
    const review = () => tree.root.find(node => node.type?.name === 'SeenReviewStep');
    assert.equal(review().props.title, 'Original title'); assert.equal(review().props.visibility, 'LINK_ONLY');
    assert.ok(tree.root.findAllByType('Text').some(node => node.props.children === 'Publish update'));
    await act(async () => { review().props.onMoveChapter('b', -1); });
    await act(async () => { await Promise.all([review().props.onPublish(), review().props.onPublish()]); });
    assert.equal(finished, 1);
    assert.equal(memory.calls.filter(call => call[0] === 'revision').length, 1);
    assert.equal(memory.read().status, 'PUBLISHED');
    assert.deepEqual(memory.read().chapters.map(item => item.stableChapterId), ['b', 'a']);
    assert.equal(memory.read().captionsEnabled, false);
    assert.deepEqual(memory.read().tags, ['travel']);
    assert.ok(memory.calls.some(call => call[0] === 'resubmit'));
  } finally { await act(async () => tree.unmount()); }
});
test('concurrent Seen edits are rejected before any mutation', async () => {
  const memory = memoryApi(publication), SeenComposer = composerHarness(memory); let tree;
  await act(async () => { tree = create(React.createElement(SeenComposer, { initialPublication: publication, accessToken: 'token', pricingMode: 'ONE_TIME', onBack() {}, onPublished() {} })); });
  try {
    memory.externalChange();
    await act(async () => tree.root.find(node => node.type?.name === 'SeenReviewStep').props.onSave());
    assert.equal(memory.calls.length, 0);
    assert.ok(tree.root.find(node => node.type?.name === 'SeenReviewStep').props.error.includes('changed in another session'));
  } finally { await act(async () => tree.unmount()); }
});

test('Save changes keeps the edit as a revision without publishing it', async () => {
  const memory = memoryApi(publication), SeenComposer = composerHarness(memory); let tree, finished = 0;
  await act(async () => { tree = create(React.createElement(SeenComposer, { initialPublication: publication, accessToken: 'token', pricingMode: 'ONE_TIME', onBack() {}, onPublished: () => finished++ })); });
  try {
    await act(async () => tree.root.find(node => node.type?.name === 'SeenReviewStep').props.onSave());
    assert.equal(finished, 1);
    assert.equal(memory.read().status, 'CHANGES_REQUESTED');
    assert.equal(memory.read().coverMedia.assetId, 'old-image');
    assert.equal(memory.calls.filter(call => call[0] === 'revision').length, 1);
    assert.equal(memory.calls.filter(call => call[0] === 'resubmit').length, 0);
  } finally { await act(async () => tree.unmount()); }
});

test('invitation join uses the real code once and opens the returned native profile', async () => {
  let joined = 0, tree; const calls = [];
  const { InvitationScreen } = compile('screens/InvitationScreen.tsx', {
    'react-native': native(), 'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' }, '../theme': { colors: {} },
    '../services/api': { resolveMediaUrl: value => value, api: {
      getInvitationLanding: async code => { calls.push(code); return { inviter: { name: 'Zoe Miller', username: 'zoe' }, joinedCount: 17, fanNumber: 18, previews: [] }; },
      joinInvitation: async code => { calls.push(code); joined++; return { username: 'zoe', number: 18 }; },
    } },
  });
  await act(async () => { tree = create(React.createElement(InvitationScreen, { code: 'invite-code', session: { user: {} }, onClose() {} })); });
  try {
    const button = tree.root.findByProps({ accessibilityLabel: 'Join invitation' });
    await act(async () => { button.props.onPress(); button.props.onPress(); });
    assert.equal(joined, 1); assert.deepEqual(calls, ['invite-code', 'invite-code']);
    assert.equal(tree.root.findByType('PublicProfileScreen').props.person.username, 'zoe');
  } finally { await act(async () => tree.unmount()); }
});

test('reshare eligibility matches server rules, and Saved categories route to native destinations', () => {
  const { canReshareStory } = compile('utils/storyReshare.ts');
  const original = { audience: 'everyone', allowSharing: true, editorMetadata: { mentions: [{ userId: 'me' }] } };
  assert.equal(canReshareStory(original, 'me'), true);
  assert.equal(canReshareStory(original, 'other'), false);
  assert.equal(canReshareStory({ ...original, audience: 'close_circle' }, 'me'), false);
  assert.equal(canReshareStory({ ...original, allowSharing: false }, 'me'), false);
  assert.equal(canReshareStory({ ...original, editorMetadata: { ...original.editorMetadata, sourceStoryId: 'previous' } }, 'me'), false);
  const { savedCategories, savedEntryRoute } = compile('utils/savedNavigation.ts');
  assert.equal(savedCategories.length, 7);
  assert.equal(savedEntryRoute('comments', { parent: { route: '/seen/s1' } }), '/seen/s1');
  assert.equal(savedEntryRoute('comments', { parent: { type: 'wallPost', id: 'old-note', route: '/wall?post=old-note' } }), '/wall/notes/old-note');
  assert.equal(savedEntryRoute('comments', { parent: { type: 'wallShare', id: 'old-note', route: '/wall?post=old-note&shareId=share1' } }), '/wall/notes/old-note?shareId=share1');
  assert.equal(savedEntryRoute('posts', { type: 'wallPost', item: { id: 'note1' } }), '/wall/notes/note1');
  assert.equal(savedEntryRoute('posts', { type: 'seen', item: { id: 'seen1' } }), '/seen/seen1');
  assert.equal(savedEntryRoute('people', { username: 'zoe' }), '/profile/zoe');
});

test('Saved shows real category counts, opens a saved comment parent and preserves items when removal fails', async () => {
  const routes = [], calls = []; let items = [{ id: 'comment1', text: 'Useful advice', parent: { route: '/seen/s1', title: 'Original Seen' } }], fail = true, tree;
  const rn = native();
  rn.FlatList = ({ data, renderItem, ListEmptyComponent, ...props }) => React.createElement('List', props, data.length ? data.map((item, index) => React.createElement(React.Fragment, { key: item.id || index }, renderItem({ item, index }))) : ListEmptyComponent);
  const { SavedScreen } = compile('screens/SavedScreen.tsx', {
    'react-native': rn, 'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' }, '@expo/vector-icons': { Feather: 'Icon' }, '../theme': { colors: {} },
    '../components/NativeNavigation': { useNativeNavigation: () => ({ openAppLink: async path => routes.push(path), nativeDestination: null }) },
    '../utils/savedNavigation': compile('utils/savedNavigation.ts'),
    '../services/api': { resolveMediaUrl: value => value, api: {
      getSavedOverview: async () => ({ counts: { comments: 1, books: 0 } }),
      getSavedCategory: async (category, page) => { calls.push([category, page]); return { items, pagination: { page, hasMore: false } }; },
      removeSavedItem: async (category, id) => { calls.push(['remove', category, id]); if (fail) throw new Error('Please retry removal'); items = []; },
    } },
  });
  await act(async () => { tree = create(React.createElement(SavedScreen, { session: { accessToken: 'token' }, onClose() {} })); });
  try {
    assert.equal(tree.root.findAllByType('Pressable').filter(node => node.props.accessibilityLabel?.startsWith('Saved ')).length, 7);
    await act(async () => tree.root.findByProps({ accessibilityLabel: 'Saved Comments' }).props.onPress());
    assert.deepEqual(calls[0], ['comments', 1]);
    await act(async () => tree.root.findByProps({ accessibilityLabel: 'Open Useful advice' }).props.onPress());
    assert.deepEqual(routes, ['/seen/s1']);
    await act(async () => tree.root.findByProps({ accessibilityLabel: 'Remove Useful advice from Saved' }).props.onPress());
    assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Open Useful advice' }).length, 1);
    assert.ok(tree.root.findAllByType('Text').some(node => node.props.children === 'Please retry removal'));
    fail = false;
    await act(async () => tree.root.findByProps({ accessibilityLabel: 'Remove Useful advice from Saved' }).props.onPress());
    assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Open Useful advice' }).length, 0);
    assert.ok(calls.some(row => row[0] === 'remove' && row[1] === 'comments' && row[2] === 'comment1'));
  } finally { await act(async () => tree.unmount()); }
});

test('native reshare prepares the source media for the existing composer and rejects unshareable stories', async () => {
  let source = { id: 'story1', audience: 'everyone', mediaType: 'video', mediaUrl: 'https://media.test/story.mp4', allowSharing: true, editorMetadata: { mentions: [{ userId: 'me' }] }, owner: { username: 'zoe' } };
  const downloads = [], files = []; let tree;
  class File {
    constructor(_cache, name) { this.uri = `file://cache/${name}`; this.exists = false; files.push(this); }
    static async downloadFileAsync(url, file) { downloads.push(url); file.exists = true; return file; }
    delete() { this.exists = false; }
  }
  const { StoryRouteScreen } = compile('screens/StoryRouteScreen.tsx', {
    'react-native': native(), 'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' }, 'expo-file-system': { File, Paths: { cache: 'cache' } },
    '../components/NativeNavigation': { useNativeNavigation: () => ({ openAppLink() {}, nativeDestination: null }) },
    '../utils/storyReshare': compile('utils/storyReshare.ts'), '../theme': { colors: {} },
    '../services/api': { resolveMediaUrl: value => value, api: { getActivityStory: async () => ({ story: source }) } },
  });
  const props = { id: 'story1', reshare: true, session: { accessToken: 'token', user: { id: 'me' } }, onClose() {} };
  await act(async () => { tree = create(React.createElement(StoryRouteScreen, props)); });
  try {
    const composer = tree.root.findByType('StoryComposer');
    assert.equal(composer.props.sourceStory.id, 'story1');
    assert.equal(composer.props.initialAsset.type, 'video/mp4');
    assert.ok(composer.props.initialAsset.uri.startsWith('file://cache/'));
    assert.deepEqual(downloads, ['https://media.test/story.mp4']);
  } finally { await act(async () => tree.unmount()); }
  assert.equal(files[0].exists, false, 'temporary copied media is released');
  source = { ...source, allowSharing: false };
  await act(async () => { tree = create(React.createElement(StoryRouteScreen, props)); });
  try { assert.equal(tree.root.findAllByType('StoryComposer').length, 0); assert.equal(downloads.length, 1); }
  finally { await act(async () => tree.unmount()); }
});

test('story upload sends the source ID, audience and retry key through the native multipart API', async () => {
  const previous = global.FormData, uploads = [];
  class Form { constructor() { this.values = new Map(); } append(key, value) { this.values.set(key, value); } }
  global.FormData = Form;
  try {
    const { api } = compile('services/api.ts', {
      '../utils/requestTimeout': { RequestTimeoutError: class extends Error {}, withRequestTimeout: operation => operation(new AbortController().signal) },
      './monitoring': { monitorApiRequest: (_path, operation) => operation() },
      './storyFileUpload': { uploadStoryFile: async (url, options) => { uploads.push([url, options]); return { ok: true, json: async () => ({ data: { story: { id: 'reshared' } } }) }; } },
    });
    await api.createStory({ uri: 'file://cache/story.mp4', type: 'video/mp4', name: 'story.mp4' }, 'My caption', { sharedCard: { kind: 'story', destinationRoute: '/stories/source1' } }, 'token', { sourceStoryId: 'source1', publishKey: 'retry-key', audience: 'everyone', nativeFileUpload: true });
    assert.equal(uploads.length, 1);
    const form = uploads[0][1].body.values;
    assert.equal(form.get('sourceStoryId'), 'source1');
    assert.equal(form.get('publishKey'), 'retry-key');
    assert.equal(form.get('audience'), 'everyone');
    assert.equal(JSON.parse(form.get('editorMetadata')).sharedCard.destinationRoute, '/stories/source1');
  } finally { global.FormData = previous; }
});
