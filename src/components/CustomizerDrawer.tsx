import { useEffect, useState } from 'react';
import { RotateCcw, Volume2, X } from 'lucide-react';
import { ACCENT_PRESETS, DEFAULT_PREFERENCES, STUDIO_THEMES } from '../data/seedData';
import { getSoundConfig, playSound, setSoundConfig } from '../utils/soundEffects';
import type {
  CardDensityPreset,
  CardRadiusPreset,
  StudioPreferences,
  ThemeId,
} from '../types/studio';

interface CustomizerDrawerProps {
  open: boolean;
  preferences: StudioPreferences;
  onClose: () => void;
  onUpdate: (patch: Partial<StudioPreferences>) => void;
  onSelectTheme: (themeId: ThemeId) => void;
  onReset: () => void;
}

export function CustomizerDrawer({
  open,
  preferences,
  onClose,
  onUpdate,
  onSelectTheme,
  onReset,
}: CustomizerDrawerProps) {
  const [soundConfig, setSoundConfigState] = useState(() => getSoundConfig());

  useEffect(() => {
    const handleSoundChange = (e: Event) => {
      const custom = e as CustomEvent<{ enabled: boolean; volume: number }>;
      if (custom.detail) {
        setSoundConfigState(getSoundConfig());
      }
    };
    window.addEventListener('studio-sound-config-changed', handleSoundChange);
    return () => {
      window.removeEventListener('studio-sound-config-changed', handleSoundChange);
    };
  }, []);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Customize Studio Appearance"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm h-full border-l flex flex-col shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <div>
            <h2 className="font-display text-base font-bold">Customize Studio</h2>
            <p className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
              Monkeytype-style themes & Pinterest feed geometry
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customizer"
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto studio-scrollbar p-5 space-y-6">
          {/* Themes */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider opacity-70">
              Color Theme
            </h3>
            <div className="grid grid-cols-1 gap-2">
              {STUDIO_THEMES.map((theme) => {
                const active = preferences.theme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectTheme(theme.id)}
                    className="p-3 rounded-xl border flex items-center justify-between studio-smooth cursor-pointer"
                    style={{
                      backgroundColor: theme.swatchBg,
                      color: theme.mode === 'dark' ? '#ECE8DF' : '#181715',
                      borderColor: active ? theme.swatchAccent : 'var(--studio-border)',
                    }}
                  >
                    <span className="font-display text-sm font-semibold">{theme.name}</span>
                    <span className="flex items-center gap-1.5">
                      <span
                        className="w-4 h-4 rounded-full border border-black/15"
                        style={{ backgroundColor: theme.swatchSurface }}
                      />
                      <span
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: theme.swatchAccent }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Styling customizations (only customizable for standard themes; legacy theme has fixed styling) */}
          {preferences.theme === 'legacy' ? (
            <div
              className="p-3.5 rounded-xl border text-xs space-y-1.5"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-ink)',
              }}
            >
              <div className="font-semibold font-display text-sm">
                Legacy Mode Fixed Styling
              </div>
              <p className="text-[12px] opacity-75 font-body leading-relaxed">
                Legacy mode uses classic typography (Fraunces &amp; Inter) with an authentic cream and mocha palette. Accent highlights and feed geometry are locked.
              </p>
            </div>
          ) : (
            <>
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider opacity-70">
                  Accent Highlight
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {ACCENT_PRESETS.map((preset) => {
                    const active =
                      preferences.accentColor.toLowerCase() === preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() => onUpdate({ accentColor: preset.hex })}
                        className="px-2.5 py-2 rounded-xl border flex items-center gap-2 text-xs font-medium studio-smooth cursor-pointer"
                        style={{
                          borderColor: active ? preset.hex : 'var(--studio-border)',
                          backgroundColor: active
                            ? 'var(--studio-surface-muted)'
                            : 'transparent',
                        }}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: preset.hex }}
                        />
                        <span className="truncate">{preset.name}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

          {/* Masonry Columns */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider opacity-70">
              Masonry Columns
            </h3>
            <div className="grid grid-cols-4 gap-2">
              {([2, 3, 4, 5] as const).map((cols) => {
                const active = preferences.masonryColumns === cols;
                return (
                  <button
                    key={cols}
                    type="button"
                    onClick={() => onUpdate({ masonryColumns: cols })}
                    className="py-2 rounded-xl border font-mono-tabular text-xs font-semibold studio-smooth cursor-pointer"
                    style={{
                      borderColor: active
                        ? 'var(--studio-accent)'
                        : 'var(--studio-border)',
                      backgroundColor: active
                        ? 'var(--studio-surface-muted)'
                        : 'transparent',
                    }}
                  >
                    {cols} cols
                  </button>
                );
              })}
            </div>
          </section>

          {/* Card Radius */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider opacity-70">
              Card Corners
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {(['sharp', 'soft', 'round'] as CardRadiusPreset[]).map((rad) => {
                const active = preferences.cardRadius === rad;
                return (
                  <button
                    key={rad}
                    type="button"
                    onClick={() => onUpdate({ cardRadius: rad })}
                    className="py-2 rounded-xl border text-xs font-semibold capitalize studio-smooth cursor-pointer"
                    style={{
                      borderColor: active
                        ? 'var(--studio-accent)'
                        : 'var(--studio-border)',
                      backgroundColor: active
                        ? 'var(--studio-surface-muted)'
                        : 'transparent',
                    }}
                  >
                    {rad}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Card Density */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider opacity-70">
              Feed Density
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {(['compact', 'airy'] as CardDensityPreset[]).map((density) => {
                const active = preferences.cardDensity === density;
                return (
                  <button
                    key={density}
                    type="button"
                    onClick={() => onUpdate({ cardDensity: density })}
                    className="py-2 rounded-xl border text-xs font-semibold capitalize studio-smooth cursor-pointer"
                    style={{
                      borderColor: active
                        ? 'var(--studio-accent)'
                        : 'var(--studio-border)',
                      backgroundColor: active
                        ? 'var(--studio-surface-muted)'
                        : 'transparent',
                    }}
                  >
                    {density}
                  </button>
                );
              })}
            </div>
          </section>
            </>
          )}

          {/* Layout Toggles */}
          <section className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--studio-border)' }}>
            <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
              <span>Show Q&A & Live Event</span>
              <input
                type="checkbox"
                checked={preferences.showPromptBanner}
                onChange={(e) => onUpdate({ showPromptBanner: e.target.checked })}
                className="w-4 h-4 accent-current cursor-pointer"
                style={{ color: 'var(--studio-accent)' }}
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
              <span>Show Card Notes in Masonry</span>
              <input
                type="checkbox"
                checked={preferences.showCardCaptions}
                onChange={(e) => onUpdate({ showCardCaptions: e.target.checked })}
                className="w-4 h-4 accent-current cursor-pointer"
                style={{ color: 'var(--studio-accent)' }}
              />
            </label>
          </section>

          {/* Sound Effects Controls & Audio Preview */}
          <section className="space-y-3 pt-3 border-t" style={{ borderColor: 'var(--studio-border)' }}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider opacity-70">
                  Audio & Sound Effects
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                  Discord-style audio cues for messages, DMs, & reactions
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={soundConfig.enabled}
                  onChange={(e) => {
                    const updated = setSoundConfig({ enabled: e.target.checked });
                    setSoundConfigState(updated);
                    if (updated.enabled) playSound('send', true);
                  }}
                  className="w-4 h-4 accent-current cursor-pointer"
                  style={{ color: 'var(--studio-accent)' }}
                />
              </label>
            </div>

            {soundConfig.enabled && (
              <div className="space-y-3 pt-1">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span style={{ color: 'var(--studio-ink-muted)' }}>Volume</span>
                    <span className="font-mono-tabular font-medium">
                      {Math.round(soundConfig.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={soundConfig.volume}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      const updated = setSoundConfig({ volume: val });
                      setSoundConfigState(updated);
                    }}
                    className="w-full accent-current h-1.5 rounded-lg cursor-pointer"
                    style={{ color: 'var(--studio-accent)' }}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium" style={{ color: 'var(--studio-ink-muted)' }}>
                    Preview Sound Effects
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'send' as const, label: 'Send' },
                      { id: 'receive' as const, label: 'Receive' },
                      { id: 'dm' as const, label: 'Direct Msg' },
                      { id: 'reaction' as const, label: 'Reaction' },
                      { id: 'listen_together' as const, label: 'Music Sync' },
                      { id: 'notification' as const, label: 'Alert' },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => playSound(item.id, true)}
                        className="px-2 py-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 hover:opacity-85 cursor-pointer studio-smooth"
                        style={{
                          borderColor: 'var(--studio-border)',
                          backgroundColor: 'var(--studio-surface-muted)',
                        }}
                      >
                        <Volume2 size={11} className="opacity-70" />
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        <div
          className="p-4 border-t flex items-center justify-between"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 text-xs font-medium hover:opacity-75 cursor-pointer"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            <RotateCcw size={13} />
            <span>Reset ({DEFAULT_PREFERENCES.theme})</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--studio-ink)',
              color: 'var(--studio-surface)',
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
