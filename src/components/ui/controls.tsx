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
    "bg-accent text-white hover:bg-accent-hover disabled:hover:bg-accent shadow-[0_2px_12px_-2px_rgba(91,140,255,0.6)]",
  secondary:
    "bg-surface-raised text-foreground border border-border-strong hover:border-accent/60 hover:bg-surface-raised/80",
  ghost: "text-muted hover:text-foreground hover:bg-white/5",
  danger: "bg-danger/15 text-danger border border-danger/40 hover:bg-danger/25",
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
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        "disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-sm",
        BUTTON_VARIANTS[variant],
        className,
      )}
    />
  );
}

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
      <label htmlFor={inputId} className="text-[13px] font-medium text-muted">
        {label}
      </label>
      <input
        id={inputId}
        {...props}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
        className={cn(
          "h-10 rounded-lg border bg-surface px-3 text-sm text-foreground placeholder:text-faint",
          "transition-colors focus:outline-none focus:ring-2 focus:ring-accent/50",
          error ? "border-danger" : "border-border focus:border-accent",
          className,
        )}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-faint">{hint}</p>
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
    <div
      className={cn(
        "rounded-xl border border-border bg-surface/80 backdrop-blur-xl",
        className,
      )}
    >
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
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description && (
        <p className="max-w-sm text-[13px] text-faint">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
