import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.js';
import { useWebSocket } from '../hooks/useWebSocket.js';
import {
  Thermometer,
  Battery,
  Wifi,
  AlertTriangle,
  Radio,
  Zap,
  Clock,
  Search,
  Plus,
  ExternalLink,
  Activity,
  Users,
} from 'lucide-react';

interface LiveSheep {
  sheepId: string;
  tagNumber: string;
  displayName: string;
  breed?: string;
  enclosureName?: string;
  deviceSerial?: string | null;
  batteryPercentage?: number | null;
  connectivityStatus?: string;
  lastCommunicationTime?: string | null;
  wifiRssi?: number | null;
  currentActivity?: string | null;
  movementIntensity?: number | null;
  lastTemperature?: number | null;
  latestAlertSeverity?: string | null;
  latestAlertTitle?: string | null;
  accelMagnitude?: number | null;
  motionState?: string | null;
  isFallDetected?: boolean;
  isCollarLostOrOnTable?: boolean;
}

const ACTIVITY_STYLE: Record<string, string> = {
  GRAZING: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  WALKING: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  RUNNING: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  STANDING: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
  LYING: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
  RESTING: 'bg-slate-500/20 text-slate-300 border-slate-400/30',
  SCRATCHING: 'bg-orange-500/15 text-amber-300 border-orange-500/35',
  DEVICE_FALLEN: 'bg-red-600/90 text-white border-red-400',
  FREE_FALL: 'bg-amber-500/90 text-white border-amber-400',
};

export const LiveMonitoring: React.FC = () => {
  const { selectedFarmId } = useAuth();
  const { isConnected, lastMessage } = useWebSocket(selectedFarmId);

  const [selectedSheepTag, setSelectedSheepTag] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ONLINE' | 'ALERTS' | 'OFFLINE'>('ALL');
  const [packetCount, setPacketCount] = useState<number>(0);
  const [streamLogs, setStreamLogs] = useState<any[]>([]);

  // Fetch all real sheep in the herd
  const { data: herd = [], isLoading } = useQuery<LiveSheep[]>({
    queryKey: ['live-monitoring', selectedFarmId],
    queryFn: () => api.getLiveMonitoring(selectedFarmId),
    refetchInterval: isConnected ? 15000 : 4000,
  });

  // Load recent real telemetry stream once on mount
  useEffect(() => {
    api.getTelemetryStream()
      .then((records) => {
        if (Array.isArray(records) && records.length > 0) {
          setStreamLogs(
            records.slice(0, 15).map((r: any) => ({
              id: r.id,
              timestamp: r.timestamp,
              sheepTag: r.sheepTag,
              activity: r.detectedActivity || 'UNKNOWN',
              accelMag: r.accelMagnitude,
              movement: r.movementIntensity,
              temperature: r.temperatureCelsius,
              status: r.isFallDetected
                ? 'FALL'
                : r.temperatureCelsius != null && r.temperatureCelsius < 28 && (r.movementIntensity ?? 0) < 0.05
                ? 'TABLE'
                : 'NORMAL',
            }))
          );
          setPacketCount((prev) => Math.max(prev, records.length));
        }
      })
      .catch(() => {});
  }, []);

  // Auto-select first real sheep when herd loads
  useEffect(() => {
    if (!selectedSheepTag && herd.length > 0) {
      setSelectedSheepTag(herd[0].tagNumber);
    }
  }, [herd, selectedSheepTag]);

  // Append real incoming WebSocket packets to live stream log
  useEffect(() => {
    if (lastMessage?.event === 'telemetry.updated' && lastMessage.data) {
      const p = lastMessage.data;
      const isFall = Boolean(p.isFallDetected || p.activity === 'DEVICE_FALLEN');
      const isTable = Boolean(
        !isFall && (p.isCollarLostOrOnTable || (p.temperatureCelsius < 28.0 && p.movementIntensity < 0.05))
      );

      setPacketCount((c) => c + 1);
      setStreamLogs((prev) => [
        {
          id: `ws_${Date.now()}_${Math.random()}`,
          timestamp: p.timestamp || new Date().toISOString(),
          sheepTag: p.tagNumber,
          activity: p.activity,
          accelMag: p.accelMagnitude,
          movement: p.movementIntensity,
          temperature: p.temperatureCelsius,
          status: isFall ? 'FALL' : isTable ? 'TABLE' : 'NORMAL',
        },
        ...prev.slice(0, 19),
      ]);
    }
  }, [lastMessage]);

  const filteredHerd = useMemo(() => {
    return herd.filter((s) => {
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        s.displayName.toLowerCase().includes(q) ||
        s.tagNumber.toLowerCase().includes(q) ||
        (s.deviceSerial && s.deviceSerial.toLowerCase().includes(q));

      const hasAlert = Boolean(s.isFallDetected || s.latestAlertSeverity || s.currentActivity === 'DEVICE_FALLEN');
      const isOnline = s.connectivityStatus === 'ONLINE';

      if (statusFilter === 'ONLINE') return matchesSearch && isOnline;
      if (statusFilter === 'OFFLINE') return matchesSearch && !isOnline;
      if (statusFilter === 'ALERTS') return matchesSearch && hasAlert;
      return matchesSearch;
    });
  }, [herd, searchTerm, statusFilter]);

  const onlineCount = herd.filter((s) => s.connectivityStatus === 'ONLINE').length;
  const alertCount = herd.filter(
    (s) => s.isFallDetected || s.latestAlertSeverity || s.currentActivity === 'DEVICE_FALLEN'
  ).length;

  const activeSheep: LiveSheep | null =
    herd.find((s) => s.tagNumber === selectedSheepTag) || herd[0] || null;

  const activeTemp = activeSheep?.lastTemperature ?? null;
  const activeMov = activeSheep?.movementIntensity ?? null;
  const isActiveFall = Boolean(activeSheep?.isFallDetected || activeSheep?.currentActivity === 'DEVICE_FALLEN');
  const isActiveTable = Boolean(
    !isActiveFall &&
      activeSheep &&
      activeTemp !== null &&
      activeTemp < 28.0 &&
      activeMov !== null &&
      activeMov < 0.05
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 1. Sunset Peaks Glass Fleet Summary Header */}
      <div className="glass-panel rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              <span className="sunset-gradient-text">Multi-Sheep</span> Live Monitoring
            </h1>
            <span
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border backdrop-blur-md ${
                isConnected
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'}`}
              />
              <Radio className="w-3.5 h-3.5" />
              <span>{isConnected ? 'LIVE WS ACTIVE' : 'CONNECTING...'}</span>
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time Wi-Fi telemetry across all registered sheep and ESP32 collars. Select any sheep to inspect.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="glass-subtle px-3.5 py-2 rounded-xl text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-amber-400" />
            <span>{herd.length} Sheep</span>
            <span className="text-emerald-400 font-mono">({onlineCount} Online)</span>
          </div>
          {alertCount > 0 && (
            <div className="px-3.5 py-2 bg-red-500/20 backdrop-blur-md rounded-xl border border-red-500/40 text-xs font-bold text-red-200 flex items-center gap-1.5 animate-pulse">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              <span>{alertCount} Alert{alertCount > 1 ? 's' : ''}</span>
            </div>
          )}
          <div className="glass-subtle px-3.5 py-2 rounded-xl text-xs font-mono font-bold text-slate-200 flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>{packetCount} Packets</span>
          </div>
        </div>
      </div>

      {/* 2. Multi-Sheep Dark Glass Herd Grid */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search sheep by tag, name, or collar..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl glass-input"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'ONLINE', 'ALERTS', 'OFFLINE'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border backdrop-blur-md ${
                  statusFilter === tab
                    ? 'bg-gradient-to-r from-orange-500/25 to-amber-500/15 text-amber-300 border-orange-500/45 shadow-sm'
                    : 'glass-subtle text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {tab}
              </button>
            ))}
            <Link
              to="/sheep"
              className="px-3.5 py-1.5 rounded-xl text-xs sunset-btn flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Sheep</span>
            </Link>
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-36 glass-subtle rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : filteredHerd.length === 0 ? (
          <div className="text-center py-12 glass-subtle rounded-2xl border border-dashed border-white/15">
            <div className="w-12 h-12 rounded-2xl sunset-icon-box flex items-center justify-center mx-auto mb-3">
              <Radio className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-sm text-white">No Sheep Registered or Streaming Yet</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
              Power on your ESP32 collar over Wi-Fi to auto-provision it here, or register sheep manually in Sheep Herd.
            </p>
            <div className="mt-4">
              <Link
                to="/sheep"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl sunset-btn text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register Sheep &amp; Collars</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredHerd.map((s) => {
              const isSelected = activeSheep?.tagNumber === s.tagNumber;
              const isOnline = s.connectivityStatus === 'ONLINE';
              const hasAlert = Boolean(
                s.isFallDetected || s.latestAlertSeverity || s.currentActivity === 'DEVICE_FALLEN'
              );
              const badgeCls = s.currentActivity
                ? ACTIVITY_STYLE[s.currentActivity] || ACTIVITY_STYLE.RESTING
                : 'bg-white/5 text-slate-400 border-white/10';

              return (
                <button
                  key={s.sheepId}
                  type="button"
                  onClick={() => setSelectedSheepTag(s.tagNumber)}
                  className={`text-left p-4 rounded-2xl border transition-all flex flex-col justify-between gap-2.5 backdrop-blur-xl ${
                    hasAlert
                      ? 'bg-red-500/15 border-red-500/50 shadow-[0_6px_24px_rgba(239,68,68,0.20)]'
                      : isSelected
                      ? 'bg-[#1a253b]/90 border-amber-500/60 shadow-[0_8px_28px_rgba(249,115,22,0.18)] ring-1 ring-amber-400/30'
                      : 'glass-card'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-white/10 border border-white/15 text-amber-300">
                      {s.tagNumber}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        isOnline
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                          : 'bg-white/5 text-slate-400 border-white/10'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                      {isOnline ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </div>

                  <div>
                    <div className="font-bold text-sm text-white truncate">{s.displayName}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {s.deviceSerial || 'No Collar Assigned'} &bull; {s.enclosureName || 'Unassigned Paddock'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/10 w-full">
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${badgeCls}`}>
                      {s.currentActivity || 'AWAITING DATA'}
                    </span>
                    <div className="flex items-center gap-2 text-[11px] font-mono font-bold text-slate-200">
                      <span>{s.lastTemperature != null ? `${Number(s.lastTemperature).toFixed(1)}°C` : '--'}</span>
                      <span className="text-slate-400">
                        {s.batteryPercentage != null ? `${s.batteryPercentage}%` : '--'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Selected Sheep Dark Glass Inspector */}
      {activeSheep && (
        <>
          <div
            className={`p-5 rounded-2xl border backdrop-blur-2xl transition shadow-[0_10px_36px_rgba(0,0,0,0.4)] ${
              isActiveFall
                ? 'bg-red-500/15 border-red-500/50 text-red-100'
                : isActiveTable
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-100'
                : 'bg-[#131c2e]/80 border-white/15 text-slate-100'
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-white font-bold text-xl shadow-lg ${
                    isActiveFall
                      ? 'bg-red-600 animate-bounce'
                      : isActiveTable
                      ? 'bg-amber-500'
                      : 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-[0_4px_18px_rgba(249,115,22,0.35)]'
                  }`}
                >
                  {isActiveFall ? '!' : isActiveTable ? '?' : '✓'}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-lg text-white">{activeSheep.displayName}</span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-white/10 border border-white/15 text-xs font-mono font-bold text-amber-300">
                      {activeSheep.tagNumber}
                    </span>
                    <Link
                      to={`/sheep/${activeSheep.sheepId}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 underline hover:text-amber-200"
                    >
                      <span>Full Profile</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                  <p className="text-sm font-medium text-slate-300 mt-1">
                    {activeSheep.motionState ||
                      (isActiveFall
                        ? 'CRITICAL: Acute fall or drop impact detected!'
                        : isActiveTable
                        ? 'Collar detached / resting on table at ambient temperature.'
                        : activeSheep.currentActivity
                        ? 'Real-time hardware telemetry stream active.'
                        : 'Waiting for first hardware packet from collar.')}
                  </p>
                </div>
              </div>

              <div
                className={`px-4 py-2 rounded-xl text-sm font-extrabold tracking-wide uppercase shadow-sm shrink-0 border ${
                  isActiveFall
                    ? 'bg-red-600 text-white border-red-400'
                    : isActiveTable
                    ? 'bg-amber-500 text-white border-amber-300'
                    : activeSheep.currentActivity
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-white/5 text-slate-400 border-white/10'
                }`}
              >
                {activeSheep.currentActivity || 'NO DATA'}
              </div>
            </div>
          </div>

          {/* 4 Dark Glass Metric Tiles (Sunset Peaks orange-tinted icon boxes) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card p-5 rounded-2xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Detected Behavior
              </span>
              <div className="flex items-center justify-between mt-2">
                <span className="text-xl font-extrabold text-white font-mono">
                  {activeSheep.currentActivity || '--'}
                </span>
                <div className="p-2.5 rounded-xl sunset-icon-box">
                  <Activity className="w-5 h-5" />
                </div>
              </div>
              <span className="text-xs text-slate-400 block mt-2">
                Intensity: <b className="text-slate-200">{activeMov != null ? Number(activeMov).toFixed(2) : '--'}</b>
              </span>
            </div>

            <div className="glass-card p-5 rounded-2xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Collar Temperature
              </span>
              <div className="flex items-center justify-between mt-2">
                <span className="text-xl font-extrabold text-white font-mono">
                  {activeTemp != null ? `${Number(activeTemp).toFixed(1)}°C` : '--'}
                </span>
                <div className="p-2.5 rounded-xl sunset-icon-box">
                  <Thermometer className="w-5 h-5" />
                </div>
              </div>
              <span
                className={`text-xs font-semibold block mt-2 ${
                  activeTemp == null
                    ? 'text-slate-400'
                    : activeTemp < 28
                    ? 'text-amber-300'
                    : 'text-emerald-400'
                }`}
              >
                {activeTemp == null
                  ? 'Awaiting sensor reading'
                  : activeTemp < 28
                  ? 'Ambient / Off-Animal'
                  : 'Normal Body Vitals'}
              </span>
            </div>

            <div className="glass-card p-5 rounded-2xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Acceleration ||a||
              </span>
              <div className="flex items-center justify-between mt-2">
                <span className="text-xl font-extrabold text-white font-mono">
                  {activeSheep.accelMagnitude != null ? `${Number(activeSheep.accelMagnitude).toFixed(2)} g` : '--'}
                </span>
                <div className="p-2.5 rounded-xl sunset-icon-box">
                  <Zap className="w-5 h-5" />
                </div>
              </div>
              <span className="text-xs text-slate-400 block mt-2">
                {activeSheep.accelMagnitude == null
                  ? 'Awaiting IMU vector'
                  : activeSheep.accelMagnitude > 2.5
                  ? 'Shock Impact Detected'
                  : '1.0g Gravity Baseline'}
              </span>
            </div>

            <div className="glass-card p-5 rounded-2xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Battery &amp; Wi-Fi
              </span>
              <div className="flex items-center justify-between mt-2">
                <span className="text-xl font-extrabold text-white font-mono">
                  {activeSheep.batteryPercentage != null ? `${activeSheep.batteryPercentage}%` : '--'}
                </span>
                <div className="p-2.5 rounded-xl sunset-icon-box">
                  <Battery className="w-5 h-5" />
                </div>
              </div>
              <span className="text-xs text-slate-400 block mt-2 flex items-center gap-1">
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span>RSSI: {activeSheep.wifiRssi != null ? `${activeSheep.wifiRssi} dBm` : '--'}</span>
              </span>
            </div>
          </div>
        </>
      )}

      {/* 4. Real-Time Dark Glass Telemetry Feed */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-white/[0.03] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" />
            <h3 className="font-bold text-sm text-white">Live Herd Telemetry Feed (All Sheep)</h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">UTC Milliseconds</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-white/[0.02] text-slate-400 uppercase text-[10px] font-bold border-b border-white/10">
              <tr>
                <th className="py-2.5 px-4">Timestamp (UTC)</th>
                <th className="py-2.5 px-4">Sheep Tag</th>
                <th className="py-2.5 px-4">Behavior</th>
                <th className="py-2.5 px-4">||a||</th>
                <th className="py-2.5 px-4">Mov</th>
                <th className="py-2.5 px-4">Temp</th>
                <th className="py-2.5 px-4">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {streamLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Waiting for real Wi-Fi packets from ESP32 collars...
                  </td>
                </tr>
              ) : (
                streamLogs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => log.sheepTag && setSelectedSheepTag(log.sheepTag)}
                    className="hover:bg-white/[0.05] cursor-pointer transition"
                  >
                    <td className="py-2.5 px-4 text-slate-400">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour12: false })}.
                      {String(new Date(log.timestamp).getMilliseconds()).padStart(3, '0')}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-amber-300">{log.sheepTag}</td>
                    <td className="py-2.5 px-4 font-bold text-white">
                      <span className="px-2 py-0.5 rounded-lg bg-white/10 border border-white/15">{log.activity}</span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-300">
                      {log.accelMag != null ? `${log.accelMag}g` : '--'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-300">{log.movement ?? '--'}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-200">
                      {log.temperature != null ? `${log.temperature}°C` : '--'}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                          log.status === 'FALL'
                            ? 'bg-red-500/20 text-red-300 border border-red-500/35'
                            : log.status === 'TABLE'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
