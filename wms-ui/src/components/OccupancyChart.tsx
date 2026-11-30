import { useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import type { DailyOccupancyPoint } from "../types";

interface OccupancyChartProps {
  data: DailyOccupancyPoint[];
}

export function OccupancyChart({ data }: OccupancyChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 700;
  const height = 270;
  const padLeft = 42;
  const padRight = 20;
  const padTop = 24;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxCapacity = 24;

  const groupWidth = data.length > 0 ? plotW / data.length : plotW;
  const barWidth = Math.min(24, groupWidth * 0.3);

  const yFor = (val: number) => padTop + plotH - (val / maxCapacity) * plotH;
  const ticks = [0, 6, 12, 18, 24];

  return (
    <Box>
      <Stack direction="row" spacing={3} alignItems="center" sx={{ mb: 1.5, flexWrap: "wrap" }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Box sx={{ width: 14, height: 14, borderRadius: 0.5, bgcolor: "#b91c1c" }} />
          <Typography variant="body2" fontWeight={600}>
            Occupied Slots
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1} alignItems="center">
          <Box sx={{ width: 14, height: 14, borderRadius: 0.5, bgcolor: "#15803d" }} />
          <Typography variant="body2" fontWeight={600}>
            Free Capacity
          </Typography>
        </Stack>
      </Stack>

      <Box sx={{ width: "100%", overflowX: "auto" }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="7-day warehouse occupancy and free capacity chart"
          style={{ width: "100%", minWidth: 460, height: "auto", display: "block" }}
        >
          {ticks.map((t) => {
            const y = yFor(t);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={t === 0 ? undefined : "4 4"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#64748b"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {data.map((point, idx) => {
            const cx = padLeft + groupWidth * idx + groupWidth / 2;
            const occH = (point.occupied_count / maxCapacity) * plotH;
            const freeH = (point.free_count / maxCapacity) * plotH;
            const occY = padTop + plotH - occH;
            const freeY = padTop + plotH - freeH;
            const isHovered = hoveredIdx === idx;
            const shortDate = point.date.slice(5);
            const isToday = idx === data.length - 1;

            return (
              <g
                key={point.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{ cursor: "default" }}
              >
                {isHovered && (
                  <rect
                    x={padLeft + groupWidth * idx + 4}
                    y={padTop}
                    width={groupWidth - 8}
                    height={plotH}
                    rx={6}
                    fill="#f8fafc"
                  />
                )}

                <rect
                  x={cx - barWidth - 2}
                  y={occY}
                  width={barWidth}
                  height={Math.max(2, occH)}
                  rx={3}
                  fill="#b91c1c"
                >
                  <title>{`${point.date}: ${point.occupied_count} occupied`}</title>
                </rect>
                <text
                  x={cx - barWidth / 2 - 2}
                  y={occY - 5}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="#7f1d1d"
                >
                  {point.occupied_count}
                </text>

                <rect
                  x={cx + 2}
                  y={freeY}
                  width={barWidth}
                  height={Math.max(2, freeH)}
                  rx={3}
                  fill="#15803d"
                >
                  <title>{`${point.date}: ${point.free_count} free`}</title>
                </rect>
                <text
                  x={cx + barWidth / 2 + 2}
                  y={freeY - 5}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="#14532d"
                >
                  {point.free_count}
                </text>

                <text
                  x={cx}
                  y={height - 20}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isToday ? "700" : "500"}
                  fill={isToday ? "#0f2942" : "#475569"}
                >
                  {isToday ? `${shortDate} (Live)` : shortDate}
                </text>
                <text
                  x={cx}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#94a3b8"
                >
                  {point.is_synthetic ? "Sample" : "Live"}
                </text>
              </g>
            );
          })}
        </svg>
      </Box>
    </Box>
  );
}
