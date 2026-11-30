import React, { useEffect, useState } from 'react';
import { Folder, Share2, X } from 'lucide-react';
import type { MediaType, SharePayload } from '../types/stash';
import { detectPlatformAndType, extractDomain, normalizeUrl } from '../utils/shareParser';

interface ShareCaptureModalProps {
  isOpen: boolean;
  initialPayload: SharePayload | null;
  existingTopics: string[];
  activeTopicFilter: string;
  onClose: () => void;
  onSave: (data: {
    url: string;
    title: string;
    note: string;
    mediaType: MediaType;
    topic: string;
    platform: string;
    domain: string;
  }) => void;
}

const MEDIA_OPTIONS: { value: MediaType; label: string }[] = [
  { value: 'video', label: 'Video' },
  { value: 'image', label: 'Image' },
  { value: 'post', label: 'Post' },
  { value: 'article', label: 'Article' },
  { value: 'link', label: 'Link' },
];

export const ShareCaptureModal: React.FC<ShareCaptureModalProps> = ({
  isOpen,
  initialPayload,
  existingTopics,
  activeTopicFilter,
  onClose,
  onSave,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('link');
  const [topicInput, setTopicInput] = useState('');
  const [urlError, setUrlError] = useState('');
  const [topicError, setTopicError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialPayload) {
      setUrlInput(initialPayload.url);
      setTitleInput(initialPayload.title);
      setNoteInput(initialPayload.note);
      setMediaType(initialPayload.mediaType);
    } else {
      setUrlInput('');
      setTitleInput('');
      setNoteInput('');
      setMediaType('link');
    }
    setTopicInput(activeTopicFilter !== 'all' ? activeTopicFilter : '');
    setUrlError('');
    setTopicError('');
  }, [isOpen, initialPayload, activeTopicFilter]);

  if (!isOpen) return null;

  const handleUrlChange = (nextUrl: string) => {
    setUrlInput(nextUrl);
    if (urlError) setUrlError('');
    const normalized = normalizeUrl(nextUrl);
    if (normalized) {
      const detected = detectPlatformAndType(normalized);
      setMediaType(detected.mediaType);
      if (!titleInput.trim()) {
        setTitleInput(`${detected.platform} save (${extractDomain(normalized)})`);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeUrl(urlInput);
    const cleanTopic = topicInput.trim();

    let hasError = false;
    if (!normalized) {
      setUrlError('Enter a valid URL (e.g. https://youtube.com/watch?v=...)');
      hasError = true;
    }
    if (!cleanTopic) {
      setTopicError('Topic folder is required before saving to your board.');
      hasError = true;
    }
    if (hasError || !normalized) return;

    const domain = extractDomain(normalized);
    const { platform } = detectPlatformAndType(normalized);
    const finalTitle = titleInput.trim() || `${platform} — ${domain}`;

    onSave({
      url: normalized,
      title: finalTitle,
      note: noteInput.trim(),
      mediaType,
      topic: cleanTopic,
      platform,
      domain,
    });
  };

  const isFromShareSheet = Boolean(initialPayload?.url);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/35 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="capture-modal-title"
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#FAF8F4]/95 backdrop-blur-xl shadow-2xl border border-zinc-900/10 max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-zinc-300" />
        </div>

        <div className="px-6 pt-4 pb-6 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#2B4C7E]/10 text-[#2B4C7E]">
                <Share2 className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="capture-modal-title"
                  className="font-serif-editorial text-xl font-semibold text-zinc-900"
                >
                  {isFromShareSheet ? 'Log Shared Content' : 'Save to Board'}
                </h2>
                <p className="text-xs text-zinc-500">
                  {isFromShareSheet
                    ? 'Received from Share Sheet — assign a topic folder'
                    : 'Pin a URL, video, image, post, or article'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close save dialog"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-900/[0.05] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="stash-url" className="block text-xs font-medium text-zinc-700 mb-1.5">
                URL <span className="text-rose-600">*</span>
              </label>
              <input
                id="stash-url"
                type="text"
                inputMode="url"
                placeholder="https://youtube.com/watch?v=..."
                value={urlInput}
                onChange={(e) => handleUrlChange(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-zinc-900/10 bg-white/80 px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#2B4C7E] focus:bg-white focus:outline-none"
                autoFocus={!isFromShareSheet}
              />
              {urlError && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                  {urlError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="stash-topic" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Topic Folder <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Folder
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#2B4C7E]"
                  aria-hidden="true"
                />
                <input
                  id="stash-topic"
                  type="text"
                  required
                  placeholder="Type a new topic or pick below (e.g. Cinema)"
                  value={topicInput}
                  onChange={(e) => {
                    setTopicInput(e.target.value);
                    if (topicError) setTopicError('');
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-zinc-900/10 bg-white/80 pl-10 pr-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#2B4C7E] focus:bg-white focus:outline-none"
                  autoFocus={isFromShareSheet}
                />
              </div>
              {topicError && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                  {topicError}
                </p>
              )}

              {existingTopics.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Existing board topics">
                  {existingTopics.map((topic) => {
                    const selected = topicInput.trim().toLowerCase() === topic.toLowerCase();
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => {
                          setTopicInput(topic);
                          if (topicError) setTopicError('');
                        }}
                        className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          selected
                            ? 'bg-zinc-900 text-white'
                            : 'bg-zinc-900/[0.06] text-zinc-700 hover:bg-zinc-900/[0.1]'
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="stash-title" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Title
              </label>
              <input
                id="stash-title"
                type="text"
                placeholder="Readable title or headline"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-zinc-900/10 bg-white/80 px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#2B4C7E] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-zinc-700 mb-1.5">Content Type</span>
              <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-zinc-900/[0.06]">
                {MEDIA_OPTIONS.map((opt) => {
                  const active = mediaType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMediaType(opt.value)}
                      aria-pressed={active}
                      className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="stash-note" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Note (optional)
              </label>
              <textarea
                id="stash-note"
                rows={2}
                placeholder="Quick thought or reference note..."
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                className="w-full rounded-xl border border-zinc-900/10 bg-white/80 px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#2B4C7E] focus:bg-white focus:outline-none resize-none"
              />
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] flex-1 rounded-xl border border-zinc-900/10 bg-white/80 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] flex-[2] rounded-xl bg-[#2B4C7E] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#223E68] active:scale-[0.98] transition-all"
              >
                Save to Board
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
