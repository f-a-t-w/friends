import type { ReactNode } from "react";
import { Card } from "./controls";

export function Section({
  title,
  description,
  children,
  id,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  id?: string;
  footer?: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6">
      <Card>
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
          {description && (
            <p className="mt-0.5 text-[13px] text-muted">{description}</p>
          )}
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer && (
          <div className="border-t border-border px-5 py-3">{footer}</div>
        )}
      </Card>
    </section>
  );
}
