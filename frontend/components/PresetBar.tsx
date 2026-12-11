import { presets, type Preset } from "@/lib/presets";

type PresetBarProps = {
  selectedId: Preset["id"] | null;
  onSelect: (preset: Preset) => void;
};

export function PresetBar({ selectedId, onSelect }: PresetBarProps) {
  return (
    <div className="preset-bar" role="group" aria-label="Task presets">
      {presets.map((preset) => (
        <button
          key={preset.id}
          type="button"
          className="preset"
          aria-pressed={selectedId === preset.id}
          onClick={() => onSelect(preset)}
        >
          {preset.label}
        </button>
      ))}
    </div>
  );
}
