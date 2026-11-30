export type MediaType = 'video' | 'image' | 'post' | 'article' | 'link';

export interface SavedItem {
  id: string;
  url: string;
  title: string;
  note?: string;
  domain: string;
  platform: string;
  mediaType: MediaType;
  topic: string; // Compulsory user-defined folder/topic
  coverImage?: string;
  createdAt: string; // ISO string
}

export interface SharePayload {
  url: string;
  title: string;
  note: string;
  mediaType: MediaType;
  platform: string;
  domain: string;
}

export interface TopicFolder {
  name: string;
  count: number;
}

export interface FilterState {
  topic: string; // 'all' | topic name
  mediaType: MediaType | 'all';
  query: string;
}
