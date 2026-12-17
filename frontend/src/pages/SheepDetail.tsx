import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { MonthlyCircularAnalysis } from '../components/MonthlyCircularAnalysis.js';
import {
  ArrowLeft,
  Thermometer,
  Activity,
  Battery,
  Wifi,
  WifiOff,
  AlertTriangle,
  ClipboardList,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  BarChart,
  Bar,
} from 'recharts';

export const SheepDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();

  const { data: sheep, isLoading } = useQuery({
    queryKey: ['sheep-detail', id],
    queryFn: () => (id ? api.getSheep(id) : null),
    enabled: Boolean(id),
    refetchInterval: 4000,
  });

  if (isLoading || !sheep) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-amber-400"></div>
      </div>
    );
  }

  const assignedDevice = sheep.assignedDevice;
  const telemetryHistory = (sheep.recentTelemetry || []).map((t: any) => ({
    time: new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    temp: t.temperatureCelsius,
    intensity: t.movementIntensity,
    battery: t.batteryPercentage,
  }));

  const activityDistribution = (sheep.activitySummary || []).map((a: any) => ({
    activity: a.activity,
    count: a.count,
    intensity: a.avgIntensity,
  }));

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Back button & Title */}
      <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
        <Link
          to="/sheep"
          className="p-2.5 glass-subtle rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-orange-500/15 border border-orange-500/30 text-amber-300">
              {sheep.tagNumber}
            </span>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">{sheep.displayName}</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
              {sheep.monitoringStatus}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {sheep.breed} &bull; {sheep.gender} &bull; Estimated Age: {sheep.estimatedAgeMonths ?? 'N/A'} months &bull; Weight: {sheep.weightKg || 'N/A'} kg
          </p>
        </div>
      </div>

      {/* TOP VITALS GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-5 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Latest Temp (TMP117)</span>
            <div className="p-2 rounded-lg sunset-icon-box"><Thermometer className="w-4 h-4" /></div>
          </div>
          <p className="mt-2 text-2xl font-extrabold font-mono text-white">
            {telemetryHistory.length > 0 ? `${telemetryHistory[telemetryHistory.length - 1].temp}°C` : '--'}
          </p>
          <span className="text-[11px] text-slate-400">Surface collar reading</span>
        </div>

        <div className="glass-card p-5 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Current Activity</span>
            <div className="p-2 rounded-lg sunset-icon-box"><Activity className="w-4 h-4" /></div>
          </div>
          <p className="mt-2 text-2xl font-extrabold font-mono text-amber-300">
            {sheep.activitySummary?.[0]?.activity || 'RESTING'}
          </p>
          <span className="text-[11px] text-slate-400">Kinematic rule engine</span>
        </div>

        <div className="glass-card p-5 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Collar Battery</span>
            <div className="p-2 rounded-lg sunset-icon-box"><Battery className="w-4 h-4" /></div>
          </div>
          <p className="mt-2 text-2xl font-extrabold font-mono text-white">
            {assignedDevice ? `${assignedDevice.batteryPercentage}%` : 'No Device'}
          </p>
          <span className="text-[11px] text-slate-400">
            {assignedDevice ? `${assignedDevice.batteryVoltage}V LiPo` : 'Unassigned'}
          </span>
        </div>

        <div className="glass-card p-5 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Collar Link</span>
            <div className="p-2 rounded-lg sunset-icon-box">
              {assignedDevice?.connectivityStatus === 'ONLINE' ? (
                <Wifi className="w-4 h-4 text-emerald-400" />
              ) : (
                <WifiOff className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </div>
          <p className="mt-2 text-lg font-extrabold font-mono text-white truncate">
            {assignedDevice?.deviceSerial || 'Unassigned'}
          </p>
          <span className="text-[11px] text-slate-400">{assignedDevice?.model || 'ESP32-C3'}</span>
        </div>
      </div>

      {/* FULL MONTHLY DAY-BY-DAY CIRCULAR ANALYSIS */}
      <MonthlyCircularAnalysis sheepId={sheep.id} />

      {/* CHARTS: TEMPERATURE & ACTIVITY TREND (MATCHING GLOWING AREA CHARTS) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-5 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-bold text-sm text-white">Temperature Profile (Recent Readings)</h3>
              <p className="text-[11px] text-slate-400">Continuous collar contact temperature readings from TMP117.</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-lg text-[10px] bg-orange-500/15 border border-orange-500/30 text-amber-300 font-bold font-mono">
              TMP117
            </span>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={telemetryHistory} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="sheepTempGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <RechartsTooltip
                  contentStyle={{ backgroundColor: '#162947', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '12px', color: '#fff', fontSize: '12px' }}
                />
                <Area type="monotone" dataKey="temp" stroke="#fb923c" strokeWidth={2.5} fillOpacity={1} fill="url(#sheepTempGrad)" activeDot={{ r: 5, fill: '#fb923c', stroke: '#fff', strokeWidth: 2 }} name="Temp (°C)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-bold text-sm text-white">Activity Intensity Trend (Recent Readings)</h3>
              <p className="text-[11px] text-slate-400">Continuous ICM-20948 movement intensity over time.</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-lg text-[10px] bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold font-mono">
              IMU KINEMATIC
            </span>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={telemetryHistory} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="sheepActGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <RechartsTooltip
                  contentStyle={{ backgroundColor: '#162947', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '12px', color: '#fff', fontSize: '12px' }}
                />
                <Area type="monotone" dataKey="intensity" stroke="#34d399" strokeWidth={2.5} fillOpacity={1} fill="url(#sheepActGrad)" activeDot={{ r: 5, fill: '#34d399', stroke: '#fff', strokeWidth: 2 }} name="Intensity (g)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 7-DAY ACTIVITY DISTRIBUTION */}
      <div className="glass-panel p-5 rounded-2xl">
        <h3 className="font-bold text-sm text-white mb-1">Activity Distribution (Last 7 Days)</h3>
        <p className="text-[11px] text-slate-400 mb-4">Sample distribution across classified activities.</p>
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={activityDistribution}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey="activity" tick={{ fontSize: 10, fill: '#94a3b8' }} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
              <RechartsTooltip
                contentStyle={{ backgroundColor: '#162947', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '12px', color: '#fff', fontSize: '12px' }}
              />
              <Bar dataKey="count" fill="#f59e0b" radius={[6, 6, 0, 0]} name="Samples" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* LOWER SECTION: ALERTS & CLINICAL OBSERVATIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel p-5 rounded-2xl">
          <h3 className="font-bold text-sm text-white mb-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span>Health &amp; Behaviour Alerts</span>
          </h3>

          <div className="space-y-2">
            {sheep.alerts?.length > 0 ? (
              sheep.alerts.map((a: any) => (
                <div key={a.id} className="p-3 rounded-xl glass-subtle text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{a.title}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${a.isResolved ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                      {a.isResolved ? 'Resolved' : 'Active'}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-400">{a.description}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">No recent alerts recorded for this sheep.</p>
            )}
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl">
          <h3 className="font-bold text-sm text-white mb-3 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-amber-400" />
            <span>Pasture Notes &amp; Veterinary Observations</span>
          </h3>

          <div className="p-3.5 rounded-xl glass-subtle text-xs text-slate-200">
            <p className="font-bold text-white mb-1">Registration Notes:</p>
            <p className="text-slate-400">{sheep.notes || 'No registration notes entered.'}</p>
          </div>

          <div className="mt-4 p-3.5 bg-orange-500/10 border border-orange-500/25 rounded-xl text-xs text-amber-200">
            <p className="font-bold text-amber-300 mb-1">Telemetry Sensor Notice:</p>
            <p className="text-slate-300 leading-relaxed">
              All health indicators displayed are derived from neck-mounted IMU (ICM-20948) and temperature sensor (TMP117) observations. They indicate behavioural patterns and risk flags, and do not constitute a veterinary diagnosis.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
