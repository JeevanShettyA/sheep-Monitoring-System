import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.js';
import {
  Users,
  Thermometer,
  AlertTriangle,
  Cpu,
  ArrowUpRight,
  TrendingUp,
  CheckCircle2,
  Calendar,
  Plus,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { Link } from 'react-router-dom';
import { Database, Search, FileSpreadsheet, RefreshCw } from 'lucide-react';

const ACTIVITY_COLORS: Record<string, string> = {
  GRAZING: '#38A169',
  WALKING: '#4D79A8',
  RESTING: '#355982',
  STANDING: '#319795',
  LYING: '#805AD5',
  RUNNING: '#E53E3E',
  UNKNOWN: '#A0AEC0',
};

const CustomChartTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#223A5E] text-white p-2.5 rounded-xl shadow-xl border border-[#355982] text-xs">
        <p className="font-semibold text-[#9FC0E3] mb-1 font-mono">{label}</p>
        {payload.map((entry: any, index: number) => (
          <p key={`item-${index}`} className="font-bold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color || entry.stroke }} />
            <span>{entry.name}:</span>
            <span className="font-mono">{entry.value}</span>
          </p>
        ))}
      </div>
    );
  }
  return null;
};

export const Overview: React.FC = () => {
  const { selectedFarmId } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['overview', selectedFarmId],
    queryFn: () => api.getOverview(selectedFarmId),
    refetchInterval: 5000,
  });

  const [showDataset, setShowDataset] = useState(false);

  const { data: datasetData, isLoading: isDatasetLoading } = useQuery({
    queryKey: ['dataset-viewer', 200],
    queryFn: () => api.getDataset({ limit: 200 }),
    enabled: showDataset,
    refetchInterval: 4000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#223A5E]"></div>
      </div>
    );
  }

  const storageFormat = localStorage.getItem('sheep_storageFormat') || 'csv';

  const summary = data?.summary || {
    totalSheep: 0,
    activeSheep: 0,
    onlineDevices: 0,
    offlineDevices: 0,
    lowBatteryDevices: 0,
    unresolvedAlerts: 0,
  };

  const activityData = (data?.activityDistribution || []).map((item: any) => ({
    name: item.activity,
    value: item.count,
    color: ACTIVITY_COLORS[item.activity] || '#4D79A8',
  }));

  const tempTrends = data?.temperatureTrends || [];
  const hasSensors = tempTrends.length > 0 || activityData.length > 0;

  return (
    <div className="space-y-6">
      {/* HERO WELFARE STATUS BANNER */}
      <div className="relative overflow-hidden rounded-2xl bg-[#111827]/80 backdrop-blur-2xl border border-white/10 p-6 text-white shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-widest uppercase bg-orange-500/15 border border-orange-500/30 text-amber-300">
                KURISTRA TELEMETRY GATEWAY
              </span>
              <span className="flex items-center gap-1 text-[11px] text-emerald-400 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Live Telemetry Listener Active</span>
              </span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold text-white mt-1.5 tracking-tight">
              <span className="sunset-gradient-text">Kuristra</span> Pastoral Overview
            </h1>
            <p className="text-xs lg:text-sm text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Real-time monitoring and farm management platform. Ingests genuine telemetry packets from ESP32-C3 collars mounted on sheep across your grazing enclosures.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/sheep"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 sunset-btn text-xs rounded-xl"
            >
              <Plus className="w-4 h-4" />
              <span>Register Sheep</span>
            </Link>
            <Link
              to="/live"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 glass-subtle hover:bg-white/10 text-slate-200 text-xs font-semibold rounded-xl transition"
            >
              <Cpu className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Live Monitor</span>
            </Link>
          </div>
        </div>

        {/* Decorative Sunset ambient glow */}
        <div className="absolute -bottom-10 -right-10 w-56 h-56 rounded-full bg-orange-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -top-12 -left-12 w-48 h-48 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
      </div>

      {/* KPI METRIC CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Herd */}
        <div className="glass-card p-5 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider font-mono">
                Registered Sheep
              </span>
              <div className="w-9 h-9 rounded-xl sunset-icon-box flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-white tracking-tight">{summary.totalSheep}</span>
              <span className="text-xs text-slate-400 font-medium font-mono">
                ({summary.activeSheep} Active)
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-white/10 text-[11px] text-slate-400 flex items-center justify-between">
            <span>{summary.inactiveSheep} Inactive</span>
            <Link to="/sheep" className="font-bold text-amber-300 hover:text-amber-200">
              Manage &rarr;
            </Link>
          </div>
        </div>

        {/* Card 2: Devices */}
        <div className="glass-card p-5 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider font-mono">
                Collars Online
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400 border border-emerald-500/30">
                <Cpu className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-white tracking-tight">{summary.onlineDevices}</span>
              <span className="text-xs text-slate-400 font-medium font-mono">
                / {summary.onlineDevices + summary.offlineDevices} Total
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-white/10 text-[11px] text-slate-400 flex items-center justify-between">
            <span>{summary.offlineDevices} Collars Offline</span>
            <Link to="/live" className="font-bold text-amber-300 hover:text-amber-200">
              Live Stream &rarr;
            </Link>
          </div>
        </div>

        {/* Card 3: Active Flags */}
        <div className="glass-card p-5 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider font-mono">
                Active Flags
              </span>
              <div className="w-9 h-9 rounded-xl sunset-icon-box flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-white tracking-tight">{summary.unresolvedAlerts}</span>
              <span className="text-xs text-slate-400 font-medium">
                {summary.unresolvedAlerts > 0 ? 'Requires Action' : 'All Clear'}
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-white/10 text-[11px] text-slate-400 flex items-center justify-between">
            <span>{summary.lowBatteryDevices} Low Battery Units</span>
            <Link to="/alerts" className="font-bold text-amber-300 hover:text-amber-200">
              Review &rarr;
            </Link>
          </div>
        </div>

        {/* Card 4: TMP117 Collar Temp */}
        <div className="glass-card p-5 rounded-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider font-mono">
                Avg Collar Temp
              </span>
              <div className="w-9 h-9 rounded-xl sunset-icon-box flex items-center justify-center">
                <Thermometer className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-white tracking-tight font-mono">
                {tempTrends.length > 0 ? `${(tempTrends[tempTrends.length - 1].avgTemp ?? tempTrends[tempTrends.length - 1].avg_temp)}°C` : '--'}
              </span>
              <span className="text-xs text-slate-400 font-medium">
                {tempTrends.length > 0 ? 'Latest reading' : 'No stream'}
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-white/10 text-[11px] text-slate-400 flex items-center justify-between">
            <span>TMP117 Digital Sensor</span>
            <span className="text-slate-500 font-mono">±0.1°C Acc.</span>
          </div>
        </div>
      </div>

  {/* Storage & Add Options */}
  <div className="hidden lg:block lg:w-1/4">
    <div className="glass-panel rounded-2xl p-4 mb-4">
      <h3 className="font-extrabold text-sm text-white mb-3">Data Storage Options</h3>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <select
            value={storageFormat}
            onChange={(e) => {
              localStorage.setItem('sheep_storageFormat', e.target.value);
              setShowDataset(false);
              setShowDataset(true);
            }}
            className="w-full px-3 py-2 rounded-xl text-xs glass-input font-semibold"
          >
            <option value="csv">CSV File</option>
            <option value="db">PGlite Database</option>
          </select>
        </div>
        <div>
          <select
            className="w-full px-3 py-2 rounded-xl text-xs glass-input font-semibold"
          >
            <option>Auto-save Interval</option>
            <option value="1s">1 second</option>
            <option value="5s">5 seconds</option>
            <option value="10s">10 seconds</option>
            <option value="30s">30 seconds</option>
          </select>
        </div>
      </div>
      <button
        onClick={() => {
          // Trigger manual data save/export
          window.location.href = '/api/monitoring/dataset/download';
        }}
        className="sunset-btn px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 mt-3 w-full"
      >
        <Download className="w-3.5 h-3.5" /> Save Dataset
      </button>
    </div>
  </div>

  {/* Mobile-full storage options */}
  <div className="lg:hidden">
    <div className="glass-panel rounded-2xl p-4 mb-4">
      <h3 className="font-extrabold text-sm text-white">Data Storage Options</h3>
      <select
        value={storageFormat}
        onChange={(e) => {
          localStorage.setItem('sheep_storageFormat', e.target.value);
        }}
        className="w-full px-3 py-2 rounded-xl text-xs glass-input font-semibold mb-3"
      >
        <option value="csv">CSV File</option>
        <option value="db">PGlite Database</option>
      </select>
      <button
        onClick={() => {
          window.location.href = '/api/monitoring/dataset/download';
        }}
        className="sunset-btn px-4 py-2 rounded-xl text-xs w-full"
      >
        <Download className="w-3.5 h-3.5" /> Save Dataset
      </button>
    </div>
  </div>

  {/* Show toggle for mobile */}
  {showDataset ? (
    <div className="lg:hidden mt-3">
      <button
        onClick={() => setShowDataset(false)}
        className="w-full justify-center items-center text-sm text-slate-400 hover:text-white transition flex items-center gap-2"
      >
        <Search className="w-3.5 h-3.5" /> Hide Dataset
      </button>
    </div>
  )
  : (
    <div className="lg:hidden mt-3">
      <button
        onClick={() => setShowDataset(true)}
        className="w-full justify-center items-center text-sm text-slate-400 hover:text-white transition flex items-center gap-2"
      >
        <Database className="w-3.5 h-3.5" /> View Dataset
      </button>
    </div>
  )}))

  {/* CHARTS ROW WITH AUTHENTIC EMPTY STATES */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Activity Distribution */}
        <div className="glass-panel p-6 rounded-2xl flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="font-extrabold text-sm text-white">Real-Time Behaviour</h3>
              <p className="text-[11px] text-slate-400">Kinematic IMU classification</p>
            </div>
            <span className="text-[10px] text-amber-300 font-bold font-mono px-2 py-0.5 rounded bg-orange-500/15 border border-orange-500/30">
              HERD
            </span>
          </div>

          <div className="h-64 flex items-center justify-center">
            {activityData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activityData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {activityData.map((entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={entry.color} stroke="#FFFFFF" strokeWidth={2} />
                    ))}
                  </Pie>
                  <RechartsTooltip content={<CustomChartTooltip />} />
                  <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center p-6 text-xs text-slate-400">
                <p className="font-semibold text-slate-600 mb-1">No Activity Packets Yet</p>
                <p className="text-[11px] max-w-xs leading-relaxed">
                  Collar IMU classification will stream here in real time as collars transmit over MQTT.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 24-Hour Temperature Trends */}
        <div className="glass-panel p-6 rounded-2xl lg:col-span-2 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="font-extrabold text-sm text-white">24-Hour Herd Temperature Trend (°C)</h3>
              <p className="text-[11px] text-slate-400">TMP117 hourly average, minimum and peak thermal envelopes</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-lg text-[10px] bg-orange-500/15 border border-orange-500/30 text-amber-300 font-bold font-mono">
              COLLAR CONTACT
            </span>
          </div>

          <div className="h-64 flex-1 flex items-center justify-center">
            {tempTrends.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={tempTrends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="overviewTempGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f97316" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <RechartsTooltip content={<CustomChartTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="avgTemp"
                    stroke="#fb923c"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#overviewTempGrad)"
                    name="Avg Temp (°C)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center p-6 text-xs text-slate-400">
                <p className="font-semibold text-slate-600 mb-1">No Thermal Trend Recorded Yet</p>
                <p className="text-[11px] max-w-sm leading-relaxed">
                  TMP117 collar contact readings will graph automatically once wearable collars begin reporting.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* LOWER ROW: LATEST ALERTS & REAL-TIME SENSOR INGEST FEED */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Latest Alerts */}
        <div className="glass-panel p-6 rounded-2xl">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg sunset-icon-box flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <h3 className="font-extrabold text-sm text-white">Recent Welfare &amp; System Alerts</h3>
            </div>
            <Link to="/alerts" className="text-xs font-bold text-amber-300 hover:text-amber-200 transition">
              View All ({summary.unresolvedAlerts}) &rarr;
            </Link>
          </div>

          <div className="space-y-3">
            {data?.latestAlerts?.length > 0 ? (
              data.latestAlerts.map((alert: any) => (
                <div
                  key={alert.id}
                  className="p-3.5 rounded-xl glass-subtle flex items-start justify-between gap-3 hover:border-amber-500/35 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                          alert.severity === 'CRITICAL'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                            : alert.severity === 'HIGH'
                            ? 'bg-orange-500/20 text-orange-300 border border-orange-500/35'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                        }`}
                      >
                        {alert.severity}
                      </span>
                      <h4 className="text-xs font-bold text-white truncate">{alert.title}</h4>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-1 leading-relaxed">
                      {alert.description}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono shrink-0">
                    {new Date(alert.triggeredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs">
                No active alerts recorded. All systems operating normally.
              </div>
            )}
          </div>
        </div>

        {/* Real-time Telemetry Ingestion Feed */}
        <div className="glass-panel p-6 rounded-2xl">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg sunset-icon-box flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
              <h3 className="font-extrabold text-sm text-white">Live Ingest Stream</h3>
            </div>
            <span className="text-[10px] font-mono text-emerald-300 font-bold bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-500/35">
              LISTENING (QoS 1)
            </span>
          </div>

          <div className="overflow-x-auto">
            {data?.latestTelemetryReadings?.length > 0 ? (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400 font-bold">
                    <th className="pb-2.5 font-semibold">Ear Tag &amp; Name</th>
                    <th className="pb-2.5 font-semibold">Collar Temp</th>
                    <th className="pb-2.5 font-semibold">Intensity</th>
                    <th className="pb-2.5 font-semibold">Battery</th>
                    <th className="pb-2.5 font-semibold">RSSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {data.latestTelemetryReadings.map((reading: any) => (
                    <tr key={reading.id} className="hover:bg-white/[0.04] transition">
                      <td className="py-2.5 font-bold text-white">
                        {reading.sheepName}{' '}
                        <span className="text-amber-300 font-mono text-[11px]">({reading.sheepTag})</span>
                      </td>
                      <td className="py-2.5 font-mono font-bold text-slate-200">
                        {reading.temperatureCelsius}°C
                      </td>
                      <td className="py-2.5 font-mono text-slate-300">{reading.movementIntensity}</td>
                      <td className="py-2.5">
                        <span
                          className={`font-mono font-bold ${
                            reading.batteryPercentage <= 20 ? 'text-rose-400' : 'text-emerald-300'
                          }`}
                        >
                          {reading.batteryPercentage}%
                        </span>
                      </td>
                      <td className="py-2.5 font-mono text-slate-400">
                        {reading.wifiRssi ? `${reading.wifiRssi} dBm` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs">
                No sensor readings received yet. Telemetry will stream here as ESP32-C3 collars publish data.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

 {/* Dataset Toggle */}
 {showDataset ? (
   <div className="lg:hidden mt-3">
     <button
       onClick={() => setShowDataset(false)}
       className="w-full justify-center items-center text-sm text-slate-400 hover:text-white transition flex items-center gap-2"
     >
       <Search className="w-3.5 h-3.5" /> Hide Dataset
     </button>
   </div>
 )
 : (
   <div className="lg:hidden mt-3">
     <button
       onClick={() => setShowDataset(true)}
       className="w-full justify-center items-center text-sm text-slate-400 hover:text-white transition flex items-center gap-2"
     >
       <Database className="w-3.5 h-3.5" /> View Dataset
     </button>
   </div>
 )}

 {showDataset && (
   <div className="lg:block lg:w-1/4">
     <div className="glass-panel rounded-2xl p-5">
       <div className="flex items-center justify-between mb-3">
         <div>
           <h3 className="font-extrabold text-sm text-white">Raw Telemetry Dataset</h3>
           <p className="text-[10px] text-slate-400">Saved CSV rows & DB fallback</p>
         </div>
         <button
           onClick={() => setShowDataset(false)}
           className="text-[10px] text-slate-400 font-medium hover:text-white transition"
         >
           <Search className="w-3.5 h-3.5" /> Close
         </button>
       </div>
       <div className="grid grid-cols-2 gap-3 mb-4">
         <div>
           <select
             className="w-full px-3 py-2 rounded-xl text-xs glass-input font-semibold"
           >
             <option value="">All Activities</option>
             <option value="SENSOR_ON_TABLE">SENSOR_ON_TABLE</option>
             <option value="DEVICE_FALLEN">DEVICE_FALLEN</option>
             <option value="GRAZING">GRAZING</option>
             <option value="WALKING">WALKING</option>
             <option value="RUNNING">RUNNING</option>
             <option value="STANDING">STANDING</option>
             <option value="LYING">LYING</option>
             <option value="RESTING">RESTING</option>
             <option value="SCRATCHING">SCRATCHING</option>
           </select>
         </div>
         <div>
           <select
             className="w-full px-3 py-2 rounded-xl text-xs glass-input font-semibold"
           >
             <option value={200}>Latest 200</option>
             <option value={500}>Latest 500</option>
             <option value={1000}>Latest 1000</option>
           </select>
         </div>
       </div>
       <div className="overflow-x-auto rounded-border">
         <table className="w-full text-left text-[9px] font-mono whitespace-nowrap">
           <thead className="bg-[#0b101b]/90 text-slate-400 uppercase text-[8px] font-bold border-b border-white/10">
             <tr>
               <th className="py-2 px-3">Timestamp</th>
               <th className="py-2 px-3">Device</th>
               <th className="py-2 px-3">Tag</th>
               <th className="py-2 px-3">Seq</th>
               <th className="py-2 px-3">Activity</th>
             </tr>
           </thead>
           <tbody className="divide-y divide-white/5">
             {isDatasetLoading ? (
               <tr>
                 <td colSpan={5} className="py-6 text-center text-slate-400">
                   Loading dataset...
                 </td>
               </tr>
             ) : datasetData?.rows?.length === 0 ? (
               <tr>
                 <td colSpan={5} className="py-6 text-center text-slate-400">
                   No dataset rows saved yet. Connect your ESP32 to start recording samples.
                 </td>
               </tr>
             ) : datasetData?.rows.map((r: any, idx: number) => (
               <tr key={`${r.timestamp_utc}_${r.seq}_${idx}`} className="hover:bg-white/[0.04] transition">
                 <td className="py-2 px-3 text-slate-400">{r.timestamp_utc}</td>
                 <td className="py-2 px-3 text-slate-300">{r.device_serial}</td>
                 <td className="py-2 px-3 font-bold text-amber-300">{r.sheep_tag}</td>
                 <td className="py-2 px-3 text-slate-400">{r.seq}</td>
                 <td className="py-2 px-3">
                   <span
                     className={`px-2 py-0.5 rounded text-[8px] font-bold border ${r.activity === 'DEVICE_FALLEN' ? 'bg-red-500/20 text-red-300 border-red-500/35' : r.activity === 'SENSOR_ON_TABLE' ? 'bg-amber-500/20 text-amber-300 border-amber-500/35' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'}`}
                   >
                     {r.activity}
                   </span>
                 </td>
               </tr>
             ))}
           </tbody>
         </table>
       </div>
       <div className="mt-4 pt-4 border-t border-white/10 text-[9px] text-slate-500">
         <span>{datasetData?.totalRows ?? 0} saved samples</span>
         <a
           href="/api/monitoring/dataset/download"
           download="kuristra_telemetry_dataset.csv"
           className="font-medium text-emerald-400 hover:text-emerald-300 transition"
         >
           Download CSV
         </a>
       </div>
     </div>
   </div>
 )}
  </div>
)

  const summary = data?.summary || {
