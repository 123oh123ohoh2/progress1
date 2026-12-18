import { useState, type FormEvent } from 'react';
import { FolderPlus, Trash2 } from 'lucide-react';
import type { MakerProfile, ProgressPin, SavedBoard } from '../types/studio';
import { PinSpecimenVisual } from './PinSpecimenVisual';

interface BoardsViewProps {
  boards: SavedBoard[];
  pinsById: Record<string, ProgressPin>;
  makersById: Record<string, MakerProfile>;
  onCreateBoard: (name: string, description: string) => void;
  onRemovePinFromBoard: (boardId: string, pinId: string) => void;
  onOpenPin: (pinId: string) => void;
}

export function BoardsView({
  boards,
  pinsById,
  makersById,
  onCreateBoard,
  onRemovePinFromBoard,
  onOpenPin,
}: BoardsViewProps) {
  const [selectedBoardId, setSelectedBoardId] = useState<string>(boards[0]?.id ?? '');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const activeBoard = boards.find((b) => b.id === selectedBoardId) ?? boards[0];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateBoard(trimmed, newDesc.trim() || 'Curated build references and notes.');
    setNewName('');
    setNewDesc('');
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Saved Boards</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--studio-ink-muted)' }}>
            Organize visual build inspiration into curated Pinterest-style collections.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: 'var(--studio-accent)',
            color: 'var(--studio-accent-ink)',
          }}
        >
          <FolderPlus size={14} />
          <span>New Board</span>
        </button>
      </div>

      {showCreateForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end animate-modal-enter"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium mb-1">Board Name</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Analog Synthesizers"
              className="w-full px-3 py-2 rounded-xl border text-sm bg-transparent focus:outline-none"
              style={{ borderColor: 'var(--studio-border)' }}
            />
          </div>
          <div className="sm:col-span-6">
            <label className="block text-xs font-medium mb-1">Description</label>
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="What belongs in this collection?"
              className="w-full px-3 py-2 rounded-xl border text-sm bg-transparent focus:outline-none"
              style={{ borderColor: 'var(--studio-border)' }}
            />
          </div>
          <div className="sm:col-span-2 flex gap-2">
            <button
              type="submit"
              className="w-full px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer"
              style={{
                backgroundColor: 'var(--studio-ink)',
                color: 'var(--studio-surface)',
              }}
            >
              Create
            </button>
          </div>
        </form>
      )}

      {/* Board Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {boards.map((board) => {
          const isActive = activeBoard?.id === board.id;
          const previewPins = board.pinIds
            .slice(0, 3)
            .map((id) => pinsById[id])
            .filter(Boolean);

          return (
            <button
              key={board.id}
              type="button"
              onClick={() => setSelectedBoardId(board.id)}
              className="text-left rounded-2xl border overflow-hidden studio-smooth cursor-pointer"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: isActive ? 'var(--studio-accent)' : 'var(--studio-border)',
              }}
            >
              <div
                className="grid grid-cols-3 gap-1 h-28 p-1"
                style={{ backgroundColor: 'var(--studio-surface-muted)' }}
              >
                {[0, 1, 2].map((slot) => {
                  const p = previewPins[slot];
                  return (
                    <div
                      key={slot}
                      className="rounded-lg overflow-hidden h-full"
                      style={{ backgroundColor: 'var(--studio-surface)' }}
                    >
                      {p ? (
                        <PinSpecimenVisual pin={p} />
                      ) : (
                        <div className="w-full h-full opacity-30" />
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold truncate">{board.name}</h2>
                  <span
                    className="text-xs font-mono-tabular shrink-0"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {board.pinIds.length} pins
                  </span>
                </div>
                <p
                  className="text-xs mt-1 line-clamp-1"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {board.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Board Pins */}
      {activeBoard && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">
              {activeBoard.name}
              <span
                className="ml-2 text-xs font-mono-tabular font-normal"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {activeBoard.pinIds.length} saved · updated {activeBoard.updatedAt}
              </span>
            </h2>
          </div>

          {activeBoard.pinIds.length === 0 ? (
            <div
              className="rounded-2xl border p-10 text-center text-sm"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-ink-muted)',
              }}
            >
              This board has no pins yet. Hover any pin on Explore and click Save.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {activeBoard.pinIds.map((pinId) => {
                const pin = pinsById[pinId];
                if (!pin) return null;
                const author = makersById[pin.authorId];
                return (
                  <div
                    key={pin.id}
                    className="rounded-2xl border overflow-hidden flex flex-col"
                    style={{
                      backgroundColor: 'var(--studio-surface)',
                      borderColor: 'var(--studio-border)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenPin(pin.id)}
                      className="aspect-[4/3] w-full overflow-hidden block cursor-pointer"
                    >
                      <PinSpecimenVisual pin={pin} />
                    </button>
                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-semibold line-clamp-1">
                          {pin.title}
                        </h3>
                        <p
                          className="text-xs font-mono-tabular mt-0.5"
                          style={{ color: 'var(--studio-ink-muted)' }}
                        >
                          @{author?.handle ?? 'maker'} · {pin.category}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemovePinFromBoard(activeBoard.id, pin.id)}
                        className="inline-flex items-center gap-1.5 text-xs hover:opacity-75 studio-smooth cursor-pointer w-fit"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        <Trash2 size={12} />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
