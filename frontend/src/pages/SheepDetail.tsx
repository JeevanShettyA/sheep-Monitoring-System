import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import {
  ArrowLeft,
  Thermometer,
  Activity,
  Battery,
  Cpu,
  Wifi,
  WifiOff,
  AlertTriangle,
  ClipboardList,
  Calendar,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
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
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#223A5E]"></div>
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
    <div className="space-y-6">
      {/* Back button & Title */}
      <div className="flex items-center gap-4">
        <Link
          to="/sheep"
          className="p-2 bg-white rounded-lg border border-[#D0E1F2] text-[#4D79A8] hover:text-[#223A5E] hover:bg-[#F3F8FD] transition"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#D0E1F2] text-[#223A5E]">
              {sheep.tagNumber}
            </span>
            <h1 className="text-2xl font-bold text-[#223A5E]">{sheep.displayName}</h1>
            <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800">
              {sheep.monitoringStatus}
            </span>
          </div>
          <p className="text-xs text-[#4D79A8]">
            {sheep.breed} &bull; {sheep.gender} &bull; Estimated Age: {sheep.estimatedAgeMonths} months &bull; Weight: {sheep.weightKg || 'N/A'} kg
          </p>
        </div>
      </div>

      {/* TOP VITALS GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Collar Temperature */}
        <div className="bg-white p-4 rounded-xl border border-[#D0E1F2] shadow-sm">
          <div className="flex items-center justify-between text-[#4D79A8]">
            <span className="text-xs font-semibold uppercase">Latest Temp (TMP117)</span>
            <Thermometer className="w-4 h-4" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono text-[#223A5E]">
            {telemetryHistory.length > 0 ? `${telemetryHistory[telemetryHistory.length - 1].temp}°C` : 'N/A'}
          </p>
          <span className="text-[10px] text-slate-500">Surface collar reading</span>
        </div>

        {/* Current Activity */}
        <div className="bg-white p-4 rounded-xl border border-[#D0E1F2] shadow-sm">
          <div className="flex items-center justify-between text-[#4D79A8]">
            <span className="text-xs font-semibold uppercase">Current Activity</span>
            <Activity className="w-4 h-4" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono text-[#223A5E]">
            {sheep.activitySummary?.[0]?.activity || 'RESTING'}
          </p>
          <span className="text-[10px] text-slate-500">Kinematic rule engine</span>
        </div>

        {/* Wearable Battery */}
        <div className="bg-white p-4 rounded-xl border border-[#D0E1F2] shadow-sm">
          <div className="flex items-center justify-between text-[#4D79A8]">
            <span className="text-xs font-semibold uppercase">Collar Battery</span>
            <Battery className="w-4 h-4" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono text-[#223A5E]">
            {assignedDevice ? `${assignedDevice.batteryPercentage}%` : 'No Device'}
          </p>
          <span className="text-[10px] text-slate-500">
            {assignedDevice ? `${assignedDevice.batteryVoltage}V LiPo` : 'Unassigned'}
          </span>
        </div>

        {/* Connectivity */}
        <div className="bg-white p-4 rounded-xl border border-[#D0E1F2] shadow-sm">
          <div className="flex items-center justify-between text-[#4D79A8]">
            <span className="text-xs font-semibold uppercase">Collar Link</span>
            {assignedDevice?.connectivityStatus === 'ONLINE' ? (
              <Wifi className="w-4 h-4 text-emerald-600" />
            ) : (
              <WifiOff className="w-4 h-4 text-slate-400" />
            )}
          </div>
          <p className="mt-2 text-lg font-bold font-mono text-[#223A5E]">
            {assignedDevice?.deviceSerial || 'Unassigned'}
          </p>
          <span className="text-[10px] text-slate-500">{assignedDevice?.model || 'ESP32-C3'}</span>
        </div>
      </div>

      {/* CHARTS: TEMPERATURE & ACTIVITY */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Temperature Trend */}
        <div className="bg-white p-5 rounded-xl border border-[#D0E1F2] shadow-card">
          <h3 className="font-semibold text-sm text-[#223A5E] mb-1">Temperature Profile (Last 24h)</h3>
          <p className="text-[11px] text-[#4D79A8] mb-4">Continuous collar contact temperature readings from TMP117.</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={telemetryHistory}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#4D79A8' }} />
                <YAxis domain={[37, 41]} tick={{ fontSize: 10, fill: '#4D79A8' }} />
                <RechartsTooltip />
                <Line type="monotone" dataKey="temp" stroke="#223A5E" strokeWidth={2} dot={{ r: 2 }} name="Temp (°C)" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 7-Day Activity Distribution */}
        <div className="bg-white p-5 rounded-xl border border-[#D0E1F2] shadow-card">
          <h3 className="font-semibold text-sm text-[#223A5E] mb-1">Activity Distribution (Last 7 Days)</h3>
          <p className="text-[11px] text-[#4D79A8] mb-4">Sample distribution across classified activities.</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activityDistribution}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="activity" tick={{ fontSize: 10, fill: '#4D79A8' }} />
                <YAxis tick={{ fontSize: 10, fill: '#4D79A8' }} />
                <RechartsTooltip />
                <Bar dataKey="count" fill="#4D79A8" radius={[4, 4, 0, 0]} name="Samples" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* LOWER SECTION: ALERTS & CLINICAL OBSERVATIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Alerts */}
        <div className="bg-white p-5 rounded-xl border border-[#D0E1F2] shadow-card">
          <h3 className="font-semibold text-sm text-[#223A5E] mb-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <span>Health & Behaviour Alerts</span>
          </h3>

          <div className="space-y-2">
            {sheep.alerts?.length > 0 ? (
              sheep.alerts.map((a: any) => (
                <div key={a.id} className="p-3 rounded-lg border border-[#D0E1F2] bg-[#F3F8FD] text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#223A5E]">{a.title}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${a.isResolved ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                      {a.isResolved ? 'Resolved' : 'Active'}
                    </span>
                  </div>
                  <p className="mt-1 text-[#4D79A8]">{a.description}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">No recent alerts recorded for this sheep.</p>
            )}
          </div>
        </div>

        {/* Clinical Observations & Pedigree Notes */}
        <div className="bg-white p-5 rounded-xl border border-[#D0E1F2] shadow-card">
          <h3 className="font-semibold text-sm text-[#223A5E] mb-3 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#4D79A8]" />
            <span>Pasture Notes & Veterinary Observations</span>
          </h3>

          <div className="p-3 rounded-lg bg-[#F3F8FD] border border-[#D0E1F2] text-xs text-[#223A5E]">
            <p className="font-semibold mb-1">Registration Notes:</p>
            <p className="text-slate-600">{sheep.notes || 'No registration notes entered.'}</p>
          </div>

          <div className="mt-4 p-3 bg-blue-50/60 border border-blue-200/60 rounded-lg text-xs text-blue-900">
            <p className="font-semibold mb-1">Telemetry Sensor Notice:</p>
            <p className="text-blue-800 leading-relaxed">
              All health indicators displayed are derived from neck-mounted IMU (ICM-20948) and temperature sensor (TMP117) observations. They indicate behavioural patterns and risk flags, and do not constitute a veterinary diagnosis.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

