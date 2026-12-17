import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Radio,
  Users,
  AlertTriangle,
  Database,
  Bell,
  Menu,
  X,
  Wifi,
  WifiOff,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useWebSocket } from '../../hooks/useWebSocket.js';

interface NavSection {
  title: string;
  items: {
    name: string;
    path: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }[];
}

const navSections: NavSection[] = [
  {
    title: 'OPERATIONS',
    items: [
      { name: 'Live Monitoring', path: '/live', icon: Radio, badge: 'LIVE' },
      { name: 'Overview', path: '/', icon: LayoutDashboard },
      { name: 'Sheep Herd', path: '/sheep', icon: Users },
      { name: 'Health Alerts', path: '/alerts', icon: AlertTriangle },
      { name: 'ML Dataset', path: '/dataset', icon: Database },
    ],
  },
];

export const AppLayout: React.FC = () => {
  const { user, selectedFarmId } = useAuth();
  const { isConnected } = useWebSocket(selectedFarmId);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState<string>('');
  const location = useLocation();

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
      );
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleRefreshFleet = () => {
    window.location.reload();
  };

  return (
    <div className="flex h-screen text-slate-100 overflow-hidden font-sans">
      {/* DESKTOP DARK GLASS SIDEBAR */}
      <aside className="hidden lg:flex flex-col w-64 bg-[#0b101b]/80 backdrop-blur-2xl text-slate-100 shadow-[8px_0_32px_rgba(0,0,0,0.45)] z-20 select-none border-r border-white/10">
        {/* Brand Banner */}
        <div className="h-16 flex items-center px-5 gap-3 border-b border-white/10 bg-white/[0.02]">
          <div className="relative">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 via-orange-500 to-rose-500 flex items-center justify-center shadow-[0_0_20px_rgba(249,115,22,0.45)]">
              <Radio className="w-5 h-5 text-white animate-pulse" />
            </div>
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0b101b]" />
          </div>
          <div className="min-w-0">
            <h1 className="font-extrabold text-sm tracking-tight text-white flex items-center gap-1.5">
              <span>KURISTRA</span>
            </h1>
            <p className="text-[10px] text-amber-400/90 font-semibold tracking-wider uppercase">
              Sunset Peaks UI
            </p>
          </div>
        </div>

        {/* Navigation by Sections */}
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5 custom-scrollbar">
          {navSections.map((sec, secIdx) => (
            <div key={secIdx} className="space-y-1.5">
              <p className="px-3 text-[10px] font-bold text-slate-400 tracking-wider uppercase font-mono">
                {sec.title}
              </p>
              {sec.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path);

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    className={`group flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                      isActive
                        ? 'bg-gradient-to-r from-orange-500/20 to-amber-500/10 text-amber-300 shadow-[0_4px_18px_rgba(249,115,22,0.18)] border border-orange-500/35'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive ? 'text-amber-400' : 'text-slate-400 group-hover:text-amber-300'
                        }`}
                      />
                      <span className="truncate">{item.name}</span>
                    </div>

                    {item.badge && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 tracking-wider">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Operator Badge */}
        <div className="p-3 border-t border-white/10 bg-white/[0.02]">
          <div className="flex items-center justify-between p-2 rounded-xl bg-white/[0.04] border border-white/10">
            <div className="min-w-0 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white font-bold flex items-center justify-center text-xs shadow-inner">
                {user?.fullName?.charAt(0) || 'K'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate leading-tight">
                  {user?.fullName?.split(' ')[0] || 'Operator'}
                </p>
                <span className="text-[10px] text-slate-400 font-mono tracking-tight block truncate">
                  {user?.role?.replace('_', ' ') || 'OPERATOR'}
                </span>
              </div>
            </div>

            <button
              onClick={handleRefreshFleet}
              title="Refresh Live Fleet"
              className="p-1.5 text-slate-400 hover:text-amber-300 hover:bg-white/10 rounded-lg transition"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE DRAWER */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-navy-900/60 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 max-w-[85%] bg-[#223A5E] text-white h-full flex flex-col z-10 shadow-2xl">
            <div className="h-16 flex items-center justify-between px-5 border-b border-[#355982]">
              <div className="flex items-center gap-2">
                <Radio className="w-5 h-5 text-[#9FC0E3]" />
                <span className="font-bold text-white text-sm">Kuristra</span>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} className="text-[#9FC0E3] p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-4">
              {navSections.map((sec, idx) => (
                <div key={idx} className="space-y-1">
                  <p className="px-3 text-[10px] font-bold text-[#6E9ECC] tracking-wider uppercase font-mono">
                    {sec.title}
                  </p>
                  {sec.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        end={item.path === '/'}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium ${
                            isActive ? 'bg-[#355982] text-white font-semibold' : 'text-[#D0E1F2]'
                          }`
                        }
                      >
                        <Icon className="w-4 h-4 text-[#9FC0E3]" />
                        <span>{item.name}</span>
                      </NavLink>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="p-4 border-t border-[#355982]">
              <button
                onClick={handleRefreshFleet}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-[#355982] text-white rounded-lg text-xs font-semibold hover:bg-[#4D79A8] transition"
              >
                <Radio className="w-4 h-4 text-emerald-400" />
                <span>Live Fleet Connected</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTAINER */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* TOP DARK GLASS HEADER */}
        <header className="h-16 bg-[#0b101b]/70 backdrop-blur-2xl border-b border-white/10 px-4 lg:px-8 flex items-center justify-between shrink-0 shadow-[0_4px_24px_rgba(0,0,0,0.3)] z-10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-300 hover:bg-white/10 rounded-xl transition"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Farm Header Information */}
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm lg:text-base text-white">
                  {user?.farmName || 'Kuristra Pastoral Facility'}
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] bg-orange-500/15 border border-orange-500/30 text-amber-300 font-bold font-mono tracking-wide">
                  KUR-01
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Real-Time Sheep Telemetry &amp; Health Gateway
              </p>
            </div>
          </div>

          {/* Right Header Status Bar */}
          <div className="flex items-center gap-3 lg:gap-4">
            {/* Real-time local clock */}
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 glass-subtle rounded-xl text-xs font-mono font-semibold text-slate-200">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>{currentTime || '--:--:--'}</span>
            </div>

            {/* Live Telemetry Pill */}
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border backdrop-blur-md transition-all duration-200 shadow-sm ${
                isConnected
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
              }`}
            >
              {isConnected ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
                  </span>
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline tracking-wide font-mono text-[11px]">TELEMETRY LIVE</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline font-mono text-[11px]">RECONNECTING</span>
                </>
              )}
            </div>

            {/* Alerts Link */}
            <NavLink
              to="/alerts"
              className="p-2.5 text-slate-300 hover:text-amber-300 glass-subtle hover:bg-white/10 rounded-xl transition"
              title="Health Alerts"
            >
              <Bell className="w-4 h-4" />
            </NavLink>
          </div>
        </header>

        {/* MAIN BODY CONTAINER */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-8 custom-scrollbar">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
