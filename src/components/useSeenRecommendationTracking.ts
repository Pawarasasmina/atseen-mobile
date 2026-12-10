import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api } from '../services/api';
import { seenId } from '../utils/seenPresentation';
import type { Seen } from '../types';

export function useSeenRecommendationTracking(item: Seen, active: boolean, accessToken: string, entityType: 'seen' | 'feed_post' | 'profile' = 'seen') {
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const started = useRef(0), total = useRef(0), impressed = useRef(false), completed = useRef(false);
  const id = seenId(item), creatorId = String(item.creator?.id || item.creator?._id || '');
  const batchId = item.recommendationBatchId || '';
  const topics = JSON.stringify([item.category, ...(item.tags || [])].filter(Boolean));
  const send = (eventType: string, extra: Record<string, number> = {}) => {
    if (!batchId || !accessToken) return;
    void api.trackRecommendationEvents([{ eventType, entityType, entityId: id, source: entityType === 'feed_post' ? 'home' : entityType === 'profile' ? 'discover' : 'seen', metadata: { batchId, creatorId, topics: JSON.parse(topics), ...extra } }], accessToken);
  };
  useEffect(() => { const sub = AppState.addEventListener('change', state => setForeground(state === 'active')); return () => sub.remove(); }, []);
  useEffect(() => { total.current = 0; impressed.current = false; completed.current = false; }, [id, batchId]);
  useEffect(() => {
    if (!active || !foreground || !batchId) return;
    started.current = Date.now();
    const timer = setTimeout(() => { if (!impressed.current) { impressed.current = true; send('CONTENT_IMPRESSION', { visibleMs: 500, visibleThreshold: .5 }); } }, 500);
    return () => {
      clearTimeout(timer);
      const elapsed = Math.max(0, Date.now() - started.current);
      total.current += elapsed;
      if (elapsed >= 100 && !completed.current) send(elapsed < 2000 ? 'FAST_SKIP' : 'CONTENT_WATCH', { watchMs: elapsed });
    };
  }, [active, foreground, id, batchId, creatorId, topics, accessToken, entityType]);
  return (durationMs: number, measuredWatchMs?: number) => {
    if (!active || !foreground || !durationMs || completed.current) return;
    const watchMs = measuredWatchMs ?? total.current + Math.max(0, Date.now() - started.current);
    const completion = Math.min(1, watchMs / durationMs);
    if (completion >= .9) { completed.current = true; send('CONTENT_COMPLETED', { durationMs, watchMs, completion }); }
  };
}
