import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { Database, Download, RefreshCw, Search, FileSpreadsheet } from 'lucide-react';

export const DatasetViewer: React.FC = () => {
  const [search, setSearch] = useState('');
  const [activity, setActivity] = useState('');
  const [limit, setLimit] = useState(200);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['dataset-viewer', limit, activity, search],
    queryFn: () => api.getDataset({ limit, activity: activity || undefined, search: search || undefined }),
    refetchInterval: 4000,
  });

  const rows = data?.rows || [];
  const totalRows = data?.totalRows ?? 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="glass-panel rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl sunset-icon-box flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-white tracking-tight">
                <span className="sunset-gradient-text">Raw Telemetry</span> Dataset
              </h1>
              <p className="text-xs text-slate-400">
                Every real hardware sample saved to <span className="font-mono text-amber-300">{data?.filePath || 'backend/data/raw_telemetry_dataset.csv'}</span> &amp; PGlite.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="glass-subtle px-3.5 py-2 rounded-xl text-xs font-mono font-bold text-slate-200 flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-amber-400" />
            <span>{totalRows} Saved Samples</span>
          </div>
          <button
            onClick={() => refetch()}
            className="glass-subtle hover:bg-white/10 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-200 flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <a
            href="/api/monitoring/dataset/download"
            download="kuristra_telemetry_dataset.csv"
            className="sunset-btn px-4 py-2 rounded-xl text-xs flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV</span>
          </a>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by device, tag, timestamp, activity..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl glass-input"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activity}
            onChange={(e) => setActivity(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs glass-input font-semibold"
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

          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="px-3 py-2 rounded-xl text-xs glass-input font-semibold"
          >
            <option value={100}>Latest 100</option>
            <option value={200}>Latest 200</option>
            <option value={500}>Latest 500</option>
            <option value={1000}>Latest 1000</option>
          </select>
        </div>
      </div>

      {/* Dataset Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto max-h-[600px] overflow-y-auto custom-scrollbar">
          <table className="w-full text-left text-[11px] font-mono whitespace-nowrap">
            <thead className="bg-[#0b101b]/90 text-slate-400 uppercase text-[10px] font-bold border-b border-white/10 sticky top-0 z-10">
              <tr>
                <th className="py-3 px-3">Timestamp (UTC)</th>
                <th className="py-3 px-3">Device</th>
                <th className="py-3 px-3">Tag</th>
                <th className="py-3 px-3">Seq</th>
                <th className="py-3 px-3">Ax / Ay / Az (g)</th>
                <th className="py-3 px-3">Gx / Gy / Gz (rad/s)</th>
                <th className="py-3 px-3">||a||</th>
                <th className="py-3 px-3">Std</th>
                <th className="py-3 px-3">Jerk</th>
                <th className="py-3 px-3">Temp</th>
                <th className="py-3 px-3">RSSI</th>
                <th className="py-3 px-3">Label</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {isLoading ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-400">
                    Loading saved dataset...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-400">
                    No dataset rows saved yet. Connect your ESP32 to start recording samples.
                  </td>
                </tr>
              ) : (
                rows.map((r: any, idx: number) => (
                  <tr key={`${r.timestamp_utc}_${r.seq}_${idx}`} className="hover:bg-white/[0.04] transition">
                    <td className="py-2 px-3 text-slate-400">{r.timestamp_utc}</td>
                    <td className="py-2 px-3 text-slate-300">{r.device_serial}</td>
                    <td className="py-2 px-3 font-bold text-amber-300">{r.sheep_tag}</td>
                    <td className="py-2 px-3 text-slate-400">{r.seq}</td>
                    <td className="py-2 px-3 text-slate-200">
                      {r.ax}, {r.ay}, {r.az}
                    </td>
                    <td className="py-2 px-3 text-slate-400">
                      {r.gx}, {r.gy}, {r.gz}
                    </td>
                    <td className="py-2 px-3 text-white font-bold">{r.accel_mag_g}g</td>
                    <td className="py-2 px-3 text-slate-300">{r.accel_std ?? '--'}</td>
                    <td className="py-2 px-3 text-slate-300">{r.jerk_g_s ?? '--'}</td>
                    <td className="py-2 px-3 text-emerald-300 font-bold">{r.temp_c}°C</td>
                    <td className="py-2 px-3 text-slate-400">{r.wifi_rssi} dBm</td>
                    <td className="py-2 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          r.activity === 'DEVICE_FALLEN'
                            ? 'bg-red-500/20 text-red-300 border-red-500/35'
                            : r.activity === 'SENSOR_ON_TABLE'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {r.activity}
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
