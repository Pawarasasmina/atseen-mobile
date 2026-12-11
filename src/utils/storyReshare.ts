import type { DiscoverStory } from '../types';
export function canReshareStory(story: DiscoverStory, userId: string) {
  return story.audience === 'everyone' && story.allowSharing !== false && !story.editorMetadata?.sourceStoryId
    && Boolean(story.editorMetadata?.mentions?.some(mention => String(mention.userId) === userId));
}
