import React, { useEffect, useState } from 'react';
import {
  Check,
  Folder,
  FolderPlus,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { TopicFolder } from '../types/stash';

interface FolderManagerModalProps {
  isOpen: boolean;
  folders: TopicFolder[];
  activeTopic: string;
  onClose: () => void;
  onSelectFolder: (folderName: string) => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (oldName: string, newName: string) => void;
  onDeleteFolder: (folderName: string, moveTarget: string | null) => void;
}

export const FolderManagerModal: React.FC<FolderManagerModalProps> = ({
  isOpen,
  folders,
  activeTopic,
  onClose,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
}) => {
  const [newFolderName, setNewFolderName] = useState('');
  const [createError, setCreateError] = useState('');

  const [editingFolder, setEditingFolder] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [deletingFolder, setDeletingFolder] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setNewFolderName('');
    setCreateError('');
    setEditingFolder(null);
    setRenameValue('');
    setDeletingFolder(null);
    setMoveTarget('');
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) {
      setCreateError('Enter a folder name.');
      return;
    }
    if (folders.some((f) => f.name.toLowerCase() === clean.toLowerCase())) {
      setCreateError('That folder already exists.');
      return;
    }
    onCreateFolder(clean);
    setNewFolderName('');
    setCreateError('');
  };

  const startRename = (folderName: string) => {
    setDeletingFolder(null);
    setEditingFolder(folderName);
    setRenameValue(folderName);
  };

  const submitRename = (oldName: string) => {
    const clean = renameValue.trim();
    if (!clean || clean === oldName) {
      setEditingFolder(null);
      return;
    }
    onRenameFolder(oldName, clean);
    setEditingFolder(null);
  };

  const startDelete = (folder: TopicFolder) => {
    setEditingFolder(null);
    if (folder.count === 0) {
      onDeleteFolder(folder.name, null);
      return;
    }
    const other = folders.find((f) => f.name.toLowerCase() !== folder.name.toLowerCase());
    setMoveTarget(other ? other.name : 'General');
    setDeletingFolder(folder.name);
  };

  const willMergeOnRename =
    editingFolder !== null &&
    renameValue.trim().length > 0 &&
    renameValue.trim().toLowerCase() !== editingFolder.toLowerCase() &&
    folders.some((f) => f.name.toLowerCase() === renameValue.trim().toLowerCase());

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/35 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="folder-manager-title"
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#FAF8F4]/95 backdrop-blur-xl shadow-2xl border border-zinc-900/10 max-h-[88vh] flex flex-col">
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-zinc-300" />
        </div>

        <div className="px-5 pt-3 pb-4 sm:px-6 sm:pt-5 border-b border-zinc-900/[0.08] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#2B4C7E]/10 text-[#2B4C7E]">
              <Folder className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="folder-manager-title"
                className="font-serif-editorial text-xl font-semibold text-zinc-900"
              >
                Manage Folders
              </h2>
              <p className="text-xs text-zinc-500">
                Create, rename, merge, or remove topic folders
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close folder manager"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-900/[0.05] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Create New Folder */}
        <form
          onSubmit={handleCreateSubmit}
          className="px-5 py-3.5 sm:px-6 border-b border-zinc-900/[0.06] shrink-0"
        >
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <FolderPlus
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => {
                  setNewFolderName(e.target.value);
                  if (createError) setCreateError('');
                }}
                placeholder="New folder name..."
                aria-label="New folder name"
                className="w-full min-h-[42px] rounded-xl border border-zinc-900/10 bg-white/85 pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#2B4C7E] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-zinc-900 px-4 text-xs font-medium text-white hover:bg-zinc-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              Add Folder
            </button>
          </div>
          {createError && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
              {createError}
            </p>
          )}
        </form>

        {/* Folder List */}
        <div className="px-5 py-3 sm:px-6 overflow-y-auto flex-1 divide-y divide-zinc-900/[0.06]">
          {folders.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-zinc-700">No folders yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Create your first folder above or add one when saving a link.
              </p>
            </div>
          ) : (
            folders.map((folder) => {
              const isEditing = editingFolder === folder.name;
              const isDeleting = deletingFolder === folder.name;
              const isSelected = activeTopic.toLowerCase() === folder.name.toLowerCase();
              const targetOptions = folders.filter(
                (f) => f.name.toLowerCase() !== folder.name.toLowerCase()
              );

              return (
                <div key={folder.name} className="py-2.5">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitRename(folder.name);
                      }}
                      className="space-y-1.5"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingFolder(null);
                            }
                          }}
                          aria-label={`Rename folder ${folder.name}`}
                          autoFocus
                          className="min-w-0 flex-1 min-h-[40px] rounded-xl border border-[#2B4C7E]/40 bg-white px-3 text-sm text-zinc-900 focus:border-[#2B4C7E] focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Confirm rename"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 shrink-0"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingFolder(null)}
                          aria-label="Cancel rename"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-zinc-900/10 bg-white text-zinc-600 hover:text-zinc-900 shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      {willMergeOnRename && (
                        <p className="text-[11px] text-[#2B4C7E]">
                          Will merge {folder.count} {folder.count === 1 ? 'save' : 'saves'} into &ldquo;{renameValue.trim()}&rdquo;.
                        </p>
                      )}
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectFolder(folder.name);
                          onClose();
                        }}
                        className="flex items-center gap-2.5 min-h-[42px] min-w-0 flex-1 text-left rounded-xl px-2 -ml-2 hover:bg-zinc-900/[0.04] transition-colors"
                      >
                        <Folder
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-[#2B4C7E]' : 'text-zinc-500'
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={`text-sm truncate ${
                            isSelected ? 'font-semibold text-[#2B4C7E]' : 'font-medium text-zinc-900'
                          }`}
                        >
                          {folder.name}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-zinc-400 shrink-0">
                          {folder.count === 0
                            ? 'Empty'
                            : `${folder.count} ${folder.count === 1 ? 'save' : 'saves'}`}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startRename(folder.name)}
                          aria-label={`Rename ${folder.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-900/[0.05] transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startDelete(folder)}
                          aria-label={`Delete ${folder.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Safe Delete Confirmation for Non-Empty Folders */}
                  {isDeleting && (
                    <div className="mt-2 rounded-xl border border-zinc-900/10 bg-white/85 p-3 space-y-2.5">
                      <p className="text-xs text-zinc-700">
                        <strong className="font-medium text-zinc-900">{folder.name}</strong> has{' '}
                        <span className="font-mono tabular-nums">{folder.count}</span>{' '}
                        {folder.count === 1 ? 'save' : 'saves'}. Move them before deleting or remove everything:
                      </p>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <select
                          aria-label="Move saves to folder"
                          value={moveTarget}
                          onChange={(e) => setMoveTarget(e.target.value)}
                          className="min-h-[38px] flex-1 rounded-lg border border-zinc-900/10 bg-white px-2.5 text-xs font-medium text-zinc-800 focus:border-[#2B4C7E] focus:outline-none"
                        >
                          {targetOptions.map((opt) => (
                            <option key={opt.name} value={opt.name}>
                              Move to {opt.name}
                            </option>
                          ))}
                          {!targetOptions.some((o) => o.name.toLowerCase() === 'general') && (
                            <option value="General">Move to General</option>
                          )}
                        </select>

                        <button
                          type="button"
                          onClick={() => {
                            onDeleteFolder(folder.name, moveTarget || 'General');
                            setDeletingFolder(null);
                          }}
                          className="min-h-[38px] rounded-lg bg-[#2B4C7E] px-3 text-xs font-medium text-white hover:bg-[#223E68] transition-colors whitespace-nowrap"
                        >
                          Move &amp; Delete
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-zinc-900/[0.06]">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteFolder(folder.name, null);
                            setDeletingFolder(null);
                          }}
                          className="min-h-[36px] rounded-lg px-2.5 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          Delete folder &amp; {folder.count} {folder.count === 1 ? 'save' : 'saves'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingFolder(null)}
                          className="min-h-[36px] rounded-lg px-2.5 text-xs font-medium text-zinc-600 hover:text-zinc-900"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
