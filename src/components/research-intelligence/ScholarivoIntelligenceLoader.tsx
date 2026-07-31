export function ScholarivoIntelligenceLoader() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[350px] p-6 text-center space-y-4">
      <div className="relative flex items-center justify-center">
        {/* Pulse rotating loader */}
        <div className="w-16 h-16 rounded-full border-4 border-blue-50 border-t-blue-600 animate-spin" />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-blue-600 font-black text-lg select-none">S</span>
        </div>
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-bold text-slate-800 tracking-tight">
          Analyzing Research Intelligence
        </h3>
        <p className="text-xs text-slate-500 font-medium max-w-xs leading-normal">
          Calculating impact scores, platform metrics, and growth forecasts...
        </p>
      </div>
    </div>
  );
}
