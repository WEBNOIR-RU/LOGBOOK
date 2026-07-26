import { useId, useRef, useState } from "react";
import type { NavItem, User } from "../../types";
import { Icon } from "./Icon";

export type GlassNavItem = Extract<
  NavItem,
  "calendar" | "search" | "areas" | "folders" | "profile"
>;

interface GlassSwitcherOption {
  value: GlassNavItem;
  label: string;
  icon?: string;
  kind: "icon" | "avatar";
}

const OPTIONS: GlassSwitcherOption[] = [
  { value: "calendar", label: "Календарь", icon: "calendar_today", kind: "icon" },
  { value: "search", label: "История", icon: "history", kind: "icon" },
  { value: "areas", label: "Рабочая область", icon: "grid_view", kind: "icon" },
  { value: "folders", label: "Компания", icon: "domain", kind: "icon" },
  { value: "profile", label: "Профиль", kind: "avatar" },
];

function userInitials(name: string) {
  return name
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

interface LiquidGlassSwitcherProps {
  value: GlassNavItem;
  onChange: (value: GlassNavItem) => void;
  user: User;
  className?: string;
  /** На areas: иконка «+», повторный тап открывает создание */
  createMode?: boolean;
}

/**
 * Liquid-glass 5-option nav (CodePen / Den Dionigi).
 */
export function LiquidGlassSwitcher({
  value,
  onChange,
  user,
  className = "",
  createMode = false,
}: LiquidGlassSwitcherProps) {
  const name = useId();
  const rootRef = useRef<HTMLFieldSetElement>(null);
  const [previous, setPrevious] = useState("1");
  const initials = userInitials(user.fullName || user.name || "U");

  const selectedIndex = Math.max(
    0,
    OPTIONS.findIndex((option) => option.value === value),
  );
  const optionAttr = String(selectedIndex + 1);

  return (
    <fieldset
      ref={rootRef}
      className={`lg-switcher ${className}`.trim()}
      data-previous={previous}
      data-option={optionAttr}
    >
      <legend className="lg-switcher__legend">Навигация</legend>

      {OPTIONS.map((option, index) => {
        const cOption = String(index + 1);
        const checked = option.value === value;
        const iconName =
          option.value === "areas" && createMode
            ? "add"
            : option.icon;
        const label =
          option.value === "areas" && createMode ? "Создать" : option.label;

        return (
          <label
            key={option.value}
            className="lg-switcher__option"
            onClick={() => {
              // Re-tap on the active tab (e.g. "+" create on areas). Radio onChange
              // does not fire on iOS when the input is already checked.
              if (checked) {
                setPrevious(optionAttr);
                onChange(option.value);
              }
            }}
          >
            <input
              className="lg-switcher__input"
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              aria-label={label}
              data-option={cOption}
              onChange={() => {
                setPrevious(optionAttr);
                onChange(option.value);
              }}
            />
            <span className="lg-switcher__icon" aria-hidden="true">
              {option.kind === "avatar" ? (
                user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt=""
                    className="lg-switcher__avatar lg-switcher__avatar--image"
                  />
                ) : (
                  <span className="lg-switcher__avatar">{initials}</span>
                )
              ) : (
                <Icon name={iconName!} className="text-[18px]" />
              )}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
