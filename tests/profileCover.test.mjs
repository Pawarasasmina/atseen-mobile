import test from 'node:test';
import assert from 'node:assert/strict';
import { profileCoverMedia, profileDraftPreview, isProfileVideo, profileCoverSources } from '../src/utils/profileCover.ts';

test('profile grid identifies actual backend video covers instead of sending MP4 files to Image', () => {
  assert.equal(isProfileVideo({ mediaType: 'VIDEO', resourceType: 'video', secureUrl: 'https://cdn.example/signed-cover' }), true);
  assert.equal(isProfileVideo({ secureUrl: 'https://cdn.example/cover.mp4?signature=abc' }), true);
  assert.equal(isProfileVideo({ format: 'webm', playbackUrl: '/media/cover' }), true);
  assert.equal(isProfileVideo({ mimeType: 'video/mp4' }), true);
  assert.equal(isProfileVideo({ mediaType: 'IMAGE', secureUrl: '/photo.jpg' }), false);
});

test('video preview preserves signed URLs and falls back from the mobile rendition to the original file', () => {
  const original = 'https://cdn.example/video/authenticated/s--signature--/cover.mp4?token=abc';
  const mobile = 'https://cdn.example/video/authenticated/s--other--/q_auto/cover.mp4?token=abc';
  assert.deepEqual(profileCoverSources({ mediaType: 'VIDEO', mobileDataUrl: mobile, secureUrl: original, url: original }), [mobile, original]);
});

test('series preview and draft tiles retain media metadata needed for the video renderer', () => {
  const video = { mediaType: 'VIDEO', secureUrl: '/draft-cover.mp4' };
  assert.equal(profileCoverMedia({ coverMedia: video }), video);
  assert.equal(profileCoverMedia({ previewSeens: [{ coverMedia: video }] }), video);
  assert.equal(profileCoverMedia({ coverMedia: {}, introMedia: video }), video);
});

test('blank records remain blank and a published cover takes precedence over a series preview', () => {
  const image = { mediaType: 'IMAGE', secureUrl: '/cover.jpg' };
  assert.equal(profileCoverMedia({ coverMedia: image, previewSeens: [{ coverMedia: { secureUrl: '/other.mp4' } }] }), image);
  assert.equal(profileCoverMedia({}), undefined);
  assert.deepEqual(profileCoverSources(undefined), []);
  assert.deepEqual(profileCoverSources({ secureUrl: '/photo.jpg', thumbnailUrl: '/thumb.jpg' }), ['/photo.jpg', '/thumb.jpg']);
});

test('Drafts collection uses an existing draft cover instead of an empty newest draft', () => {
  const blank = { id: 'new-blank', coverMedia: undefined };
  const withCover = { id: 'covered', coverMedia: { mediaType: 'IMAGE', secureUrl: '/private/draft-cover.jpg' } };
  assert.equal(profileDraftPreview([blank, withCover]), withCover);
  assert.equal(profileDraftPreview([blank]), blank);
  assert.equal(profileDraftPreview([]), undefined);
});

test('iOS uses a backend-signed native rendition and never retries the unsupported WebM originals', () => {
  const media = { mediaType: 'VIDEO', format: 'webm', iosPlaybackUrl: 'https://cdn.example/s--ios-signature--/cover.mp4?token=1', mobileDataUrl: 'https://cdn.example/s--mobile--/cover.webm', secureUrl: 'https://cdn.example/s--original--/cover.webm' };
  assert.deepEqual(profileCoverSources(media, 'ios'), [media.iosPlaybackUrl]);
  assert.deepEqual(profileCoverSources(media, 'android'), [media.mobileDataUrl, media.secureUrl]);
  assert.deepEqual(profileCoverSources({ ...media, iosPlaybackUrl: undefined }, 'ios'), []);
  assert.deepEqual(profileCoverSources({ mediaType: 'VIDEO', format: 'mp4', secureUrl: '/cover.mp4' }, 'ios'), ['/cover.mp4']);
});
