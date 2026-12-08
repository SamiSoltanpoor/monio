/* charts.js — فضای نام نمودارها؛ پیاده‌سازی در widgets.js (W.*) است.
   این فایل فقط Charts را به‌عنوان رابط عمومی نمودارها فراهم می‌کند. */
"use strict";

const Charts = {
  pie: W.pieChart,
  timeline: W.timelineChart,
  bar: W.barChart,
  line: W.lineChart,
  empty: W.emptyChart,
  canvas: W.chartCanvas,
};
