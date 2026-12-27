import type {
  ButtonHTMLAttributes,
  ComponentPropsWithRef,
  ReactNode,
} from "react";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

const BUTTON_VARIANTS = {
  primary:
    "bg-accent text-white hover:bg-accent-hover disabled:hover:bg-accent",
  secondary:
    "bg-surface-raised text-foreground hover:bg-border disabled:hover:bg-surface-raised",
  ghost: "text-muted hover:text-foreground hover:bg-hover",
  danger: "bg-danger/10 text-danger hover:bg-danger/20",
} as const;

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex items-center justify-center shrink-0 gap-2 rounded-lg font-semibold transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-10 px-3 text-[15px]" : "h-11 px-4 text-base",
        BUTTON_VARIANTS[variant],
        className,
      )}
    />
  );
}

export const INPUT_CLASS =
  "h-11 w-full min-w-0 rounded-lg border border-transparent bg-surface-raised px-3.5 text-base text-foreground placeholder:text-faint";

// ComponentPropsWithRef so callers can pass `ref` — in React 19 it's an
// ordinary prop and rides along with the spread onto <input>.
type FieldProps = ComponentPropsWithRef<"input"> & {
  label: string;
  error?: string;
  hint?: ReactNode;
};

export function Field({
  label,
  error,
  hint,
  className,
  id,
  ...props
}: FieldProps) {
  const inputId = id ?? props.name;
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="text-[15px] font-semibold text-foreground"
      >
        {label}
      </label>
      <input
        id={inputId}
        {...props}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
        className={cn(INPUT_CLASS, error && "border-danger", className)}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-xl bg-surface shadow-paper", className)}>
      {children}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent",
        className,
      )}
      aria-hidden="true"
    />
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-5 py-10 text-center">
      <p className="font-heading text-lg text-foreground">{title}</p>
      {description && (
        <p className="max-w-sm text-[15px] text-muted">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
