import { useRef } from "react";
import type { AppearanceMode } from "../settings/schema";

export function SectionHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="section-heading">
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}

export function RangeField({
  id,
  label,
  description,
  value,
  min,
  max,
  unit,
  native,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  native?: boolean;
  unit: "px" | "s" | "min";
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const spokenUnit = { px: "pixel", s: "second", min: "minute" }[unit];
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {description && (
        <span className="field-description" id={id + "-hint"}>
          {description}
        </span>
      )}
      <div className="field-control">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={1}
          value={value}
          aria-describedby={description ? id + "-hint" : undefined}
          aria-valuetext={
            native ? "WhatsApp default" : value + " " + spokenUnit + (value === 1 ? "" : "s")
          }
          disabled={disabled}
          onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        />
        <output htmlFor={id} aria-hidden="true">
          {native ? "Default" : value + " " + unit}
        </output>
      </div>
    </div>
  );
}

export function Toggle({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="toggle-row" htmlFor={id}>
      <span className="toggle-copy">
        <span className="toggle-label" id={id + "-label"}>
          {label}
        </span>
        {description && (
          <span className="toggle-description" id={id + "-hint"}>
            {description}
          </span>
        )}
      </span>
      <input
        id={id}
        className="switch-input"
        type="checkbox"
        role="switch"
        aria-labelledby={id + "-label"}
        aria-describedby={description ? id + "-hint" : undefined}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
    </label>
  );
}

export function RestoreButton({
  disabled,
  reset,
  label = "Restore",
}: {
  disabled: boolean;
  reset: () => void;
  label?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="button button--danger"
        disabled={disabled}
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </button>
      <dialog ref={dialog} aria-labelledby="reset-title" aria-describedby="reset-hint">
        <h2 id="reset-title">Restore default settings?</h2>
        <p id="reset-hint">
          This removes your theme and wallpaper and turns off blur, idle protection and the chat
          header shortcut. Your notes, replies and reminders stay saved.
        </p>
        <form method="dialog" className="button-row">
          <button className="button">Cancel</button>
          <button
            className="button button--danger"
            type="button"
            disabled={disabled}
            onClick={() => {
              dialog.current?.close();
              reset();
            }}
          >
            Restore defaults
          </button>
        </form>
      </dialog>
    </>
  );
}

export function ModePicker({
  value,
  disabled,
  onChange,
}: {
  value: AppearanceMode;
  disabled: boolean;
  onChange: (value: AppearanceMode) => void;
}) {
  return (
    <fieldset className="mode-picker" disabled={disabled}>
      <legend>SECCHATS theme</legend>
      <div className="mode-options">
        {(["system", "light", "dark"] as const).map((mode) => (
          <label className="mode-option" key={mode}>
            <input
              type="radio"
              name="appearance-mode"
              value={mode}
              checked={value === mode}
              onChange={() => onChange(mode)}
            />
            <span className={"theme-swatch theme-swatch--" + mode} aria-hidden="true" />
            <span>{mode === "system" ? "System" : mode === "light" ? "Light" : "Dark"}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
