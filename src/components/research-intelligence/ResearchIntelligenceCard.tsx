import { useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface ResearchIntelligenceCardProps {
  id: string;
  title: string;
  value: string | number | null;
  subtitle: string;
  icon: string;
  gradient: string; // e.g. "linear-gradient(135deg, ...)"
  borderColor: string; // e.g. "#6AD582"
  accentColor: string; // e.g. "#149D48"
  tileGradient: string;
  tileShadow: string;
  isActive: boolean;
  isComingSoon: boolean;
  onClick: () => void;
  loading?: boolean;
}

export function ResearchIntelligenceCard({
  title,
  value,
  subtitle,
  icon,
  gradient,
  borderColor,
  accentColor,
  tileGradient,
  tileShadow,
  isActive,
  isComingSoon,
  onClick,
  loading = false,
}: ResearchIntelligenceCardProps) {
  const [hovered, setHovered] = useState(false);

  const cardStyle: React.CSSProperties = {
    background: gradient,
    border: isActive ? `2px solid ${accentColor}` : `1px solid ${borderColor}`,
    boxShadow: isActive || hovered
      ? "0 12px 28px rgba(20, 45, 90, 0.14)"
      : "0 6px 18px rgba(20, 45, 90, 0.08)",
    transform: hovered ? "translateY(-4px)" : "translateY(0)",
    transition: "180ms ease",
    opacity: isComingSoon ? 0.82 : 1,
    height: "150px",
  };

  const titleStyle: React.CSSProperties = {
    fontSize: "16px",
    fontWeight: 700,
    lineHeight: 1.2,
    color: "#0B1F4D",
    whiteSpace: "normal",
    overflow: "visible",
    textOverflow: "unset",
  };

  const valueStyle: React.CSSProperties = {
    fontSize: "32px",
    fontWeight: 800,
    lineHeight: 1.05,
    letterSpacing: "-0.02em",
    color: "#071A3D",
    whiteSpace: "normal",
    overflow: "visible",
    textOverflow: "unset",
  };

  const supportStyle: React.CSSProperties = {
    fontSize: "13px",
    fontWeight: 500,
    lineHeight: 1.25,
    color: "#29436D",
  };

  const badgeStyle: React.CSSProperties = {
    fontSize: "10px",
    fontWeight: 700,
    letterSpacing: "0.02em",
    textTransform: "uppercase",
  };

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={cardStyle}
      className="p-[14px] rounded-[18px] flex flex-col justify-between overflow-hidden relative select-none cursor-pointer w-full"
    >
      {/* Top Section */}
      <div className="w-full">
        {/* Icon & Title Row */}
        <div className="flex items-center gap-[10px] w-full">
          {/* Rounded-square Icon Tile (40x40px) */}
          <div
            className="shrink-0 flex items-center justify-center w-[40px] h-[40px] rounded-[11px]"
            style={{
              background: tileGradient,
              boxShadow: tileShadow,
            }}
          >
            <img
              src={icon}
              className="w-[22px] h-[22px] shrink-0"
              alt=""
            />
          </div>

          {/* Title and potential Badge */}
          <div className="flex-1 min-w-0">
            <h4 style={titleStyle} className="truncate sm:whitespace-normal">{title}</h4>
            {isComingSoon && (
              <span
                style={badgeStyle}
                className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-[#0B1F4D]/10 text-[#0B1F4D]"
              >
                Coming Soon
              </span>
            )}
          </div>
        </div>

        {/* Value Section */}
        <div className="w-full mt-[10px]">
          {loading ? (
            <div className="flex items-center h-8">
              <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
            </div>
          ) : (
            <div style={valueStyle}>
              {value !== null ? value : "—"}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Area */}
      <div className="flex items-end justify-between gap-3 mt-[8px] w-full">
        <p style={supportStyle} className="flex-1 leading-tight">
          {subtitle}
        </p>

        {/* Circular Arrow Button (30x30px) */}
        <div
          className={cn(
            "w-[30px] h-[30px] rounded-full flex items-center justify-center transition-all duration-200 shrink-0 shadow-[0_2px_8px_rgba(0,0,0,0.06)]"
          )}
          style={{
            backgroundColor: isActive ? accentColor : "#ffffff",
            color: isActive ? "#ffffff" : accentColor,
          }}
        >
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </div>
      </div>
    </div>
  );
}
