import { jsonPlaceholderClient } from '@/api/clients';

export interface PostDto {
  id: number;
  userId: number;
  title: string;
  body: string;
}

export const NOTIFICATION_PAGE_SIZE = 5;

/**
 * Polls the posts feed, five records at a time.
 *
 * `GET /posts?_limit=5` alone always returns the same five ids, so after the
 * first poll nothing would ever look "new". Advancing `_start` by one page per
 * poll keeps the endpoint (and the "new id ⇒ new notification" rule) intact
 * while producing a realistic stream of arrivals. The window wraps at 100, the
 * size of the JSONPlaceholder corpus.
 */
export async function fetchNotificationPosts(start: number, signal?: AbortSignal): Promise<PostDto[]> {
  return jsonPlaceholderClient.get<PostDto[]>('/posts', {
    searchParams: { _limit: NOTIFICATION_PAGE_SIZE, _start: start % 100 },
    signal,
  });
}
