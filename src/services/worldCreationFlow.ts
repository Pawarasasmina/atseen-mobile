import { api, type PickedUpload } from './api';
import type { ExperiencePublication } from '../types';
import type { CoverCrop } from '../utils/worldCoverCrop';
import type { CoverTrim } from '../utils/videoCoverTrim';

type Cover = PickedUpload & { crop?: CoverCrop; trim?: CoverTrim };
export type PendingWorldCreation = { publication: ExperiencePublication; uploadedCover?: Cover };
export async function saveWorldCreation({ pending, payload, cover, onStage }: {
  pending: { current: PendingWorldCreation | null };
  payload: Parameters<typeof api.createWorldDraft>[0]; cover: Cover | null; onStage: (value: string) => void;
}) {
  onStage('Saving World details');
  if (pending.current) {
    const id = String(pending.current.publication.id || pending.current.publication._id || '');
    const current = await api.getWorldManagement(id);
    const updated = await api.updateWorldDraft(id, Number(current.publication.statusVersion || 0), payload);
    pending.current.publication = updated.publication;
  } else {
    const created = await api.createWorldDraft(payload);
    pending.current = { publication: created.publication };
  }
  const draft = pending.current;
  const id = String(draft.publication.id || draft.publication._id || '');
  if (!id) throw new Error('The World draft response was incomplete. Please retry.');
  if (cover && draft.uploadedCover !== cover) {
    onStage('Uploading World cover');
    const uploaded = await api.uploadWorldCover(id, cover, Number(draft.publication.statusVersion || 0), cover.crop, cover.trim);
    draft.publication = uploaded.publication; draft.uploadedCover = cover;
  }
  onStage('Opening your World');
  return api.getWorldManagement(id);
}
