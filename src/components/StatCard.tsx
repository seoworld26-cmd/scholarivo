import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: React.ReactNode;
  value: number | string;
  icon?: React.ReactNode;
  iconClassName?: string;
  description?: string;
  accent?: boolean;
  className?: string;
  delay?: number;
  style?: React.CSSProperties;
  iconPosition?: "top-left" | "top-right";
  animate?: boolean;
  labelPosition?: "top-left" | "top-right";
  labelStyle?: React.CSSProperties;
  valueStyle?: React.CSSProperties;
  descriptionStyle?: React.CSSProperties;
}

export function StatCard({ label, value, icon, iconClassName, description, accent, className, delay = 0, style, iconPosition = "top-right", animate = true, labelPosition = "top-left", labelStyle, valueStyle, descriptionStyle }: StatCardProps) {
  const resolvedValue = typeof value === "number" && !Number.isFinite(value) ? 0 : value;
  const [displayed, setDisplayed] = useState(typeof resolvedValue === "number" ? 0 : resolvedValue);
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const revealTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          revealTimer.current = window.setTimeout(() => setVisible(true), delay);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => {
      observer.disconnect();
      if (revealTimer.current) window.clearTimeout(revealTimer.current);
    };
  }, [delay]);

  useEffect(() => {
    if ((!visible && animate) || typeof resolvedValue !== "number") {
      if (typeof resolvedValue !== "number") setDisplayed(resolvedValue);
      return;
    }
    if (!animate) { setDisplayed(resolvedValue); return; }
    const duration = 1000;
    const steps = 40;
    const increment = resolvedValue / steps;
    let current = 0;
    const timer = setInterval(() => {
      current += increment;
      if (current >= resolvedValue) {
        setDisplayed(resolvedValue);
        clearInterval(timer);
      } else {
        setDisplayed(Math.floor(current));
      }
    }, duration / steps);
    return () => clearInterval(timer);
  }, [animate, resolvedValue, visible]);

  return (
    <div
      ref={ref}
      className={cn(
        "glass-card hover-lift rounded-xl p-5 flex flex-col gap-2 transition-all duration-300",
        visible || !animate ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4",
        accent && "border-primary/20 bg-primary/5",
        className
      )}
      style={{ ...style, transitionDelay: `${delay}ms` }}
    >
      <div className={`flex items-center ${icon ? "justify-between" : labelPosition === "top-right" ? "justify-end text-right" : "justify-start"} ${iconPosition === "top-left" ? "flex-row-reverse" : ""}`}>
        <p className="text-sm font-medium text-muted-foreground leading-tight" style={labelStyle}>{label}</p>
        {icon && (
          <div className={cn("p-2 rounded-lg", iconClassName || (accent ? "bg-primary/10 text-primary" : "bg-accent text-accent-foreground"))}>
            {icon}
          </div>
        )}
      </div>
      <p className={cn(
        "text-3xl font-bold tracking-tight metric-value",
        accent ? "text-primary dark:text-[oklch(0.70_0.15_195)]" : "text-foreground dark:text-[oklch(0.75_0.12_220)]"
      )} style={valueStyle}>
        {displayed}
      </p>
      {description && <p className="text-xs text-muted-foreground" style={descriptionStyle}>{description}</p>}
    </div>
  );
}
