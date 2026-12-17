import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { Calendar, ChevronLeft, ChevronRight, Thermometer, AlertTriangle, Activity } from 'lucide-react';

interface DayEntry {
  day: number;
  date: string;
  totalSamples: number;
  dominantActivity: string | null;
  avgTemp: number | null;
  alertCount: number;
  activities: Record<string, number>;
}

const ACTIVITY_COLOR: Record<string, string> = {
  GRAZING: '#10b981',
  WALKING: '#38bdf8',
  RUNNING: '#f43f5e',
  STANDING: '#6366f1',
  LYING: '#a855f7',
  RESTING: '#f59e0b',
  SCRATCHING: '#fb923c',
  UNKNOWN: '#64748b',
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArcSlice(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number
) {
  const p1 = polarToCartesian(cx, cy, outerR, endAngle);
  const p2 = polarToCartesian(cx, cy, outerR, startAngle);
  const p3 = polarToCartesian(cx, cy, innerR, startAngle);
  const p4 = polarToCartesian(cx, cy, innerR, endAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 0 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 1 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const MonthlyCircularAnalysis: React.FC<{ sheepId: string }> = ({ sheepId }) => {
  const now = new Date();
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [selectedDayNum, setSelectedDayNum] = useState<number>(now.getDate());

  const { data, isLoading } = useQuery({
    queryKey: ['sheep-monthly-analysis', sheepId, year, month],
    queryFn: () => api.getSheepMonthlyAnalysis(sheepId, year, month),
    enabled: Boolean(sheepId),
    refetchInterval: 10000,
  });

  const handlePrevMonth = () => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
    setSelectedDayNum(1);
  };

  const handleNextMonth = () => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
    setSelectedDayNum(1);
  };

  const days: DayEntry[] = data?.days || [];
  const daysInMonth = data?.daysInMonth || 30;
  const maxSamples = Math.max(1, ...days.map((d) => d.totalSamples));
  const selectedDay = days.find((d) => d.day === selectedDayNum) || days[0] || null;

  const cx = 180;
  const cy = 180;
  const innerR = 76;
  const minOuterR = 96;
  const maxOuterR = 152;
  const sliceDeg = 360 / daysInMonth;
  const gapDeg = 1.6;

  return (
    <div className="glass-panel rounded-2xl p-6 space-y-5">
      {/* Header + Month Picker */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl sunset-icon-box flex items-center justify-center">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-extrabold text-sm text-white">
              <span className="sunset-gradient-text">Full Monthly</span> Day-by-Day Circular Analysis
            </h3>
            <p className="text-[11px] text-slate-400">
              Each radial slice = 1 day ({daysInMonth} days). Click any day on the wheel to inspect activity &amp; temperature.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-2 rounded-xl glass-subtle text-slate-300 hover:text-white hover:bg-white/10 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-3.5 py-1.5 rounded-xl glass-subtle text-xs font-bold text-amber-300 font-mono min-w-[130px] text-center">
            {MONTH_NAMES[month - 1]} {year}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            className="p-2 rounded-xl glass-subtle text-slate-300 hover:text-white hover:bg-white/10 transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="h-72 flex items-center justify-center text-xs text-slate-400">
          Loading circular monthly wheel...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Interactive 360° Day-by-Day Circular Wheel */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <svg viewBox="0 0 360 360" className="w-full max-w-[360px] drop-shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
              {/* Subtle concentric guide rings */}
              <circle cx={cx} cy={cy} r={innerR - 4} fill="rgba(15,22,36,0.8)" stroke="rgba(255,255,255,0.08)" />
              <circle cx={cx} cy={cy} r={maxOuterR} fill="none" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 4" />

              {days.map((d, idx) => {
                const startA = idx * sliceDeg + gapDeg / 2;
                const endA = (idx + 1) * sliceDeg - gapDeg / 2;
                const midA = (startA + endA) / 2;
                const isSelected = selectedDay?.day === d.day;

                const ratio = d.totalSamples > 0 ? Math.sqrt(d.totalSamples / maxSamples) : 0;
                const outerR = d.totalSamples > 0 ? minOuterR + ratio * (maxOuterR - minOuterR) : innerR + 14;
                const color = d.dominantActivity
                  ? ACTIVITY_COLOR[d.dominantActivity] || '#64748b'
                  : 'rgba(255,255,255,0.07)';

                const pathD = describeArcSlice(cx, cy, innerR, outerR, startA, endA);
                const labelPos = polarToCartesian(cx, cy, maxOuterR + 14, midA);

                return (
                  <g
                    key={d.day}
                    onClick={() => setSelectedDayNum(d.day)}
                    className="cursor-pointer transition-opacity"
                  >
                    <path
                      d={pathD}
                      fill={color}
                      fillOpacity={d.totalSamples > 0 ? (isSelected ? 1 : 0.78) : 0.35}
                      stroke={isSelected ? '#fbbf24' : 'rgba(8,12,20,0.7)'}
                      strokeWidth={isSelected ? 2.2 : 1}
                    />
                    {/* Day number around perimeter */}
                    {(d.day === 1 || d.day % 2 === 1 || isSelected) && (
                      <text
                        x={labelPos.x}
                        y={labelPos.y}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={isSelected ? '10' : '8.5'}
                        fontWeight={isSelected ? '800' : '600'}
                        fill={isSelected ? '#fbbf24' : d.totalSamples > 0 ? '#cbd5e1' : '#475569'}
                        className="font-mono select-none"
                      >
                        {d.day}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Center Hub Info */}
              <text x={cx} y={cy - 22} textAnchor="middle" fill="#94a3b8" fontSize="10" className="font-mono uppercase">
                {selectedDay ? selectedDay.date : `${MONTH_NAMES[month - 1]}`}
              </text>
              <text x={cx} y={cy + 2} textAnchor="middle" fill="#ffffff" fontSize="16" fontWeight="800">
                {selectedDay?.dominantActivity || 'NO DATA'}
              </text>
              <text x={cx} y={cy + 22} textAnchor="middle" fill="#fbbf24" fontSize="11" fontWeight="700" className="font-mono">
                {selectedDay ? `${selectedDay.totalSamples} samples` : '0 samples'}
              </text>
            </svg>

            {/* Color Legend */}
            <div className="flex flex-wrap items-center justify-center gap-3 mt-2 text-[10px] text-slate-300">
              {Object.entries(ACTIVITY_COLOR)
                .filter(([k]) => k !== 'UNKNOWN')
                .map(([act, hex]) => (
                  <span key={act} className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: hex }} />
                    <span>{act}</span>
                  </span>
                ))}
            </div>
          </div>

          {/* Right: Selected Day Breakdown & Monthly Summary */}
          <div className="lg:col-span-6 space-y-4">
            {/* Month Totals */}
            <div className="grid grid-cols-3 gap-3">
              <div className="glass-subtle p-3.5 rounded-xl">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Active Days</span>
                <span className="text-lg font-extrabold text-white font-mono">
                  {data?.activeDays ?? 0} / {daysInMonth}
                </span>
              </div>
              <div className="glass-subtle p-3.5 rounded-xl">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Month Samples</span>
                <span className="text-lg font-extrabold text-amber-300 font-mono">
                  {data?.totalSamples ?? 0}
                </span>
              </div>
              <div className="glass-subtle p-3.5 rounded-xl">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Top Activity</span>
                <span className="text-sm font-extrabold text-emerald-300 font-mono truncate block mt-0.5">
                  {data?.dominantActivity || '--'}
                </span>
              </div>
            </div>

            {/* Selected Day Card */}
            {selectedDay && (
              <div className="glass-card p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div>
                    <span className="text-xs font-bold text-amber-300 font-mono">
                      Day {selectedDay.day} &bull; {selectedDay.date}
                    </span>
                    <h4 className="text-sm font-extrabold text-white mt-0.5">
                      Dominant: {selectedDay.dominantActivity || 'No Activity Recorded'}
                    </h4>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono">
                    <span className="flex items-center gap-1 text-slate-200">
                      <Thermometer className="w-3.5 h-3.5 text-rose-400" />
                      {selectedDay.avgTemp != null ? `${selectedDay.avgTemp}°C` : '--'}
                    </span>
                    <span className="flex items-center gap-1 text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {selectedDay.alertCount}
                    </span>
                  </div>
                </div>

                {selectedDay.totalSamples === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    No telemetry packets recorded on {selectedDay.date}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {Object.entries(selectedDay.activities)
                      .sort((a, b) => b[1] - a[1])
                      .map(([act, cnt]) => {
                        const pct = Math.round((cnt / selectedDay.totalSamples) * 100);
                        return (
                          <div key={act} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-mono">
                              <span className="text-slate-200 font-bold flex items-center gap-1.5">
                                <Activity className="w-3 h-3 text-amber-400" />
                                {act}
                              </span>
                              <span className="text-slate-300">
                                {cnt} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: ACTIVITY_COLOR[act] || '#f59e0b',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
