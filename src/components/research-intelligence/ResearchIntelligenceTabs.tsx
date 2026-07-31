interface TabItem {
  id: string;
  label: string;
}

interface ResearchIntelligenceTabsProps {
  tabs: TabItem[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
}

export function ResearchIntelligenceTabs({ tabs, activeTab, onTabChange }: ResearchIntelligenceTabsProps) {
  return (
    <div className="flex border-b border-slate-200 overflow-x-auto select-none no-scrollbar">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`px-4 py-2.5 text-xs font-bold whitespace-nowrap transition-colors border-b-2 -mb-px outline-none ${
              isActive
                ? "border-blue-600 text-blue-600 font-extrabold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
