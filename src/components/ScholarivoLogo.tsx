interface ScholarivoLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  showByline?: boolean;
  className?: string;
  variant?: "default" | "sidebar";
}

export function ScholarivoLogo({
  size = "md",
  showText = true,
  showByline = false,
  className = "",
  variant = "default"
}: ScholarivoLogoProps) {
  const dimensions = {
    sm: { icon: 32, container: 40, fontSize: "text-sm", bylineSize: "text-[10px]" },
    md: { icon: 36, container: 44, fontSize: "text-base", bylineSize: "text-xs" },
    lg: { icon: 44, container: 54, fontSize: "text-lg", bylineSize: "text-xs" },
  };

  const { icon, container, fontSize, bylineSize } = dimensions[size];

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className="inline-flex shrink-0 items-center justify-center rounded-[10px] bg-[#EAF3FF] p-1" style={{ width: container, height: container }}>
        <img
          src="/brand/scholarivo-official-logo.png"
          alt="Scholarivo Logo"
          width={icon}
          height={icon}
          className="h-full w-full object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      </span>

      {/* Text */}
      {showText && (
        <div className="flex flex-col leading-tight">
          <span className={`font-bold ${variant === "sidebar" ? "text-white" : "text-foreground"} ${fontSize}`}>Scholarivo</span>
          {showByline && (
            <span className={`${variant === "sidebar" ? "text-white/60" : "text-muted-foreground"} ${bylineSize}`}>by AASS</span>
          )}
        </div>
      )}
    </div>
  );
}
