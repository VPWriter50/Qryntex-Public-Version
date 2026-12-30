import React, { useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  BrainCircuit,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  FolderKanban,
  Globe2,
  Landmark,
  Layers,
  Menu,
  Network,
  Newspaper,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import type { ModuleId } from '../types';
import { QryntexLogo, QryntexWordmark } from './QryntexLogo';
import { SqrynmTopHighlight } from './SqrynmTopHighlight';

interface NavItem {
  id: ModuleId;
  label: string;
  shortLabel: string;
  group: 'Core' | 'Markets & Alpha' | 'Tools';
  icon: React.ComponentType<{ className?: string }>;
}

export const MODULE_NAV_ITEMS: NavItem[] = [
  { id: 'intelligence', label: 'Intelligence OS', shortLabel: 'OS', group: 'Core', icon: BrainCircuit },
  { id: 'market', label: 'Market & Pulse', shortLabel: 'Market', group: 'Core', icon: Activity },
  { id: 'projects', label: 'Projects Intelligence', shortLabel: 'Projects', group: 'Core', icon: FolderKanban },
  { id: 'ecosystems', label: 'Ecosystems Hub', shortLabel: 'Chains', group: 'Core', icon: Network },
  { id: 'network', label: 'Qryntex Network', shortLabel: 'Network', group: 'Core', icon: Network },
  { id: 'global-markets', label: 'Global Markets Intelligence', shortLabel: 'Global Markets', group: 'Core', icon: Globe2 },
  { id: 'defi', label: 'DeFi, Yields & RWA', shortLabel: 'DeFi', group: 'Core', icon: Layers },
  { id: 'security', label: 'Security Scanner', shortLabel: 'Security', group: 'Core', icon: ShieldCheck },
  { id: 'exchanges', label: 'Exchanges (CEX/DEX)', shortLabel: 'Exchanges', group: 'Core', icon: BarChart3 },
  { id: 'alpha', label: 'Airdrops & Unlocks', shortLabel: 'Airdrops', group: 'Markets & Alpha', icon: Sparkles },
  { id: 'launchpads', label: 'Launchpads & IDO/ICO', shortLabel: 'Launchpads', group: 'Markets & Alpha', icon: Rocket },
  { id: 'fundraising', label: 'Fundraising & Rounds', shortLabel: 'Rounds', group: 'Markets & Alpha', icon: Briefcase },
  { id: 'vcs', label: 'VCs & Investors', shortLabel: 'VCs', group: 'Markets & Alpha', icon: Landmark },
  { id: 'news', label: 'Crypto News & Alpha', shortLabel: 'News', group: 'Markets & Alpha', icon: Newspaper },
  { id: 'articles', label: 'Articles & Research', shortLabel: 'Articles', group: 'Markets & Alpha', icon: BookOpen },
  { id: 'events', label: 'Events & Hackathons', shortLabel: 'Events', group: 'Markets & Alpha', icon: CalendarDays },
  { id: 'points', label: 'Points & Community', shortLabel: 'Points', group: 'Markets & Alpha', icon: Award },
  { id: 'profiler', label: 'Wallet Profiler', shortLabel: 'Profiler', group: 'Tools', icon: UserCheck },
  { id: 'swap', label: 'Swap & Bridge Directory', shortLabel: 'Routers', group: 'Tools', icon: Compass },
  { id: 'tools', label: 'Trader & Dev Tools', shortLabel: 'Tools', group: 'Tools', icon: Wrench },
];

const MOBILE_PRIMARY_IDS: ModuleId[] = ['market', 'projects', 'defi', 'security', 'alpha'];

interface SidebarProps {
  activeModule: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenSqrynm: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelectModule,
  collapsed,
  onToggleCollapse,
  onOpenSqrynm,
}) => {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [moduleFilter, setModuleFilter] = useState('');
  const filteredNavItems = moduleFilter.trim()
    ? MODULE_NAV_ITEMS.filter(
        (m) =>
          m.label.toLowerCase().includes(moduleFilter.trim().toLowerCase()) ||
          m.shortLabel.toLowerCase().includes(moduleFilter.trim().toLowerCase()) ||
          m.group.toLowerCase().includes(moduleFilter.trim().toLowerCase())
      )
    : MODULE_NAV_ITEMS;

  const handleMobileSelect = (id: ModuleId) => {
    onSelectModule(id);
    setMobileDrawerOpen(false);
  };

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-white dark:bg-[#070B12] border-r border-slate-200 dark:border-[#1E293B] transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-[#1E293B] shrink-0">
          {!collapsed ? (
            <button
              type="button"
              onClick={() => onSelectModule('market')}
              className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0052FF] rounded"
            >
              <QryntexWordmark logoSize={30} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectModule('market')}
              className="mx-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0052FF] rounded"
              aria-label="Qryntex Home"
            >
              <QryntexLogo size={30} />
            </button>
          )}
        </div>

        {!collapsed && (
          <div className="px-3 pt-3 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                placeholder="Filter 18 modules..."
                aria-label="Filter navigation modules"
                className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
              />
              {moduleFilter && (
                <button
                  type="button"
                  onClick={() => setModuleFilter('')}
                  aria-label="Clear module filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        <nav
          className="flex-1 overflow-y-auto py-3 px-3 space-y-1"
          aria-label="Primary Modules"
        >
          {filteredNavItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            const prevGroup = idx > 0 ? filteredNavItems[idx - 1].group : null;
            const showGroupHeading = !collapsed && item.group !== prevGroup;

            return (
              <React.Fragment key={item.id}>
                {showGroupHeading && (
                  <div className="pt-3 pb-1 px-3 text-xs font-semibold text-slate-400 dark:text-slate-500">
                    {item.group}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onSelectModule(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap min-h-[40px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0052FF] ${
                    isActive
                      ? 'bg-[#0052FF] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#0F1623]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              </React.Fragment>
            );
          })}
          {!collapsed && filteredNavItems.length === 0 && (
            <div className="px-3 py-4 text-xs text-slate-400 text-center">
              No matching modules
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-[#1E293B] space-y-2.5 shrink-0">
          {/* Uniswap CCA Community Support Side Box */}
          {!collapsed ? (
            <SqrynmTopHighlight onOpenFullSqrynm={onOpenSqrynm} variant="sidebar" />
          ) : (
            <button
              type="button"
              onClick={onOpenSqrynm}
              title="Uniswap CCA · Community Support (SQRYNM)"
              aria-label="Open SQRYNM Uniswap CCA Details"
              className="w-full flex items-center justify-center p-2 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] transition-colors min-h-[40px]"
            >
              <Layers className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectModule('company')}
            title={collapsed ? 'Company & Sources' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap min-h-[40px] ${
              activeModule === 'company'
                ? 'bg-[#0052FF] text-white'
                : 'bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-600'
            }`}
          >
            <Building2 className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="truncate">Company &amp; Sources</span>}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#0F1623] border border-transparent hover:border-slate-200 dark:hover:border-[#1E293B] transition-colors min-h-[38px]"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                <span>Collapse Sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white/95 dark:bg-[#070B12]/95 backdrop-blur border-t border-slate-200 dark:border-[#1E293B] grid grid-cols-6"
      >
        {MOBILE_PRIMARY_IDS.map((id) => {
          const item = MODULE_NAV_ITEMS.find((m) => m.id === id)!;
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleMobileSelect(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors min-h-[44px] ${
                isActive
                  ? 'text-[#0052FF] dark:text-[#38BDF8]'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-[54px]">{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen((v) => !v)}
          className={`flex flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors min-h-[44px] ${
            mobileDrawerOpen
              ? 'text-[#0052FF] dark:text-[#38BDF8]'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Menu className="w-4 h-4 shrink-0" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/75 flex items-end">
          <div className="w-full rounded-t-2xl bg-white dark:bg-[#070B12] border-t border-slate-200 dark:border-[#1E293B] p-4 max-h-[82vh] overflow-y-auto space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-[#1E293B]">
              <span className="text-base font-semibold text-slate-900 dark:text-white">
                All Qryntex Modules
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close modules drawer"
                className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <SqrynmTopHighlight
              onOpenFullSqrynm={() => {
                setMobileDrawerOpen(false);
                onOpenSqrynm();
              }}
              variant="drawer"
            />

            <div className="grid grid-cols-2 gap-2">
              {MODULE_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMobileSelect(item.id)}
                    className={`flex items-center gap-2.5 px-3 py-3 rounded-lg text-[13px] font-medium border text-left ${
                      isActive
                        ? 'bg-[#0052FF] border-[#0052FF] text-white'
                        : 'bg-slate-50 dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => handleMobileSelect('company')}
                className={`col-span-2 flex items-center gap-2.5 px-3 py-3 rounded-lg text-[13px] font-medium border text-left ${
                  activeModule === 'company'
                    ? 'bg-[#0052FF] border-[#0052FF] text-white'
                    : 'bg-slate-50 dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-800 dark:text-slate-200'
                }`}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span>Company Profile &amp; Data Sources</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
