"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type FastingEntry = {
  id: string;
  date: string;
  eatingEndTime: string;
  eatingStartTimeNextDay: string;
  fastingHours: number | null;
  targetMet: boolean;
  failedAfter19: boolean;
  foodNotes: string;
  comment: string;
  createdAt: string;
};

type WeightEntry = {
  id: string;
  date: string;
  weight: number;
  createdAt: string;
};

const STORAGE_KEYS = {
  fasting: "fasting_entries_v1",
  weights: "weight_entries_v1",
};

function formatHours(hours: number | null) {
  if (hours === null || Number.isNaN(hours)) return "-";
  const whole = Math.floor(hours);
  const minutes = Math.round((hours - whole) * 60);
  if (minutes === 60) return `${whole + 1}h`;
  if (minutes === 0) return `${whole}h`;
  return `${whole}h ${minutes}m`;
}

function timeToMinutes(value: string) {
  if (!value || !value.includes(":")) return null;
  const [h, m] = value.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function calculateFastingHours(endTime: string, startTime: string) {
  const endMinutes = timeToMinutes(endTime);
  const startMinutes = timeToMinutes(startTime);
  if (endMinutes === null || startMinutes === null) return null;
  const total = 24 * 60 - endMinutes + startMinutes;
  return Math.round((total / 60) * 10) / 10;
}

function isTargetMet(endTime: string) {
  const endMinutes = timeToMinutes(endTime);
  if (endMinutes === null) return false;
  return endMinutes <= 19 * 60;
}

function isAfter19(endTime: string) {
  const endMinutes = timeToMinutes(endTime);
  if (endMinutes === null) return false;
  return endMinutes > 19 * 60;
}

function getWeekKey(dateStr: string) {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function getCurrentDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function loadData<T>(key: string, fallback: T) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveData(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

function makeId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function MetricCard({
  title,
  value,
  subvalue,
  tone = "default",
}: {
  title: string;
  value: string;
  subvalue: string;
  tone?: "default" | "good" | "warn";
}) {
  const toneClass = tone === "good" ? "good" : tone === "warn" ? "warn" : "";
  return (
    <div className={`card pad ${toneClass}`}>
      <div className="metric-label">{title}</div>
      <div className="metric-value">{value}</div>
      <div className="metric-sub">{subvalue}</div>
    </div>
  );
}

export default function FastingTrackerApp() {
  const [entries, setEntries] = useState<FastingEntry[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);

  const [entryForm, setEntryForm] = useState({
    date: getCurrentDateString(),
    eatingEndTime: "19:00",
    eatingStartTimeNextDay: "11:00",
    foodNotes: "",
    comment: "",
  });

  const [weightForm, setWeightForm] = useState({
    date: getCurrentDateString(),
    weight: "",
  });

  useEffect(() => {
    setEntries(loadData<FastingEntry[]>(STORAGE_KEYS.fasting, []));
    setWeights(loadData<WeightEntry[]>(STORAGE_KEYS.weights, []));
  }, []);

  useEffect(() => {
    saveData(STORAGE_KEYS.fasting, entries);
  }, [entries]);

  useEffect(() => {
    saveData(STORAGE_KEYS.weights, weights);
  }, [weights]);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [entries]
  );

  const sortedWeights = useMemo(
    () => [...weights].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    [weights]
  );

  const currentWeekKey = getWeekKey(getCurrentDateString());
  const currentWeekEntries = sortedEntries.filter((entry) => getWeekKey(entry.date) === currentWeekKey);

  const weeklyStats = useMemo(() => {
    const total = currentWeekEntries.length;
    const successful = currentWeekEntries.filter((e) => e.targetMet).length;
    const failed = currentWeekEntries.filter((e) => e.failedAfter19).length;
    const longFastCount = currentWeekEntries.filter((e) => (e.fastingHours ?? 0) >= 18).length;
    const avgFast = total
      ? currentWeekEntries.reduce((sum, e) => sum + (e.fastingHours || 0), 0) / total
      : 0;
    const longestFast = total ? Math.max(...currentWeekEntries.map((e) => e.fastingHours || 0)) : 0;

    return {
      total,
      successful,
      failed,
      successPct: total ? Math.round((successful / total) * 100) : 0,
      failPct: total ? Math.round((failed / total) * 100) : 0,
      longFastCount,
      hasLongFast: longFastCount > 0,
      avgFast: Math.round(avgFast * 10) / 10,
      longestFast: Math.round(longestFast * 10) / 10,
    };
  }, [currentWeekEntries]);

  const latestEntry = sortedEntries[0] || null;
  const latestWeight = sortedWeights[sortedWeights.length - 1] || null;
  const previousWeight = sortedWeights.length > 1 ? sortedWeights[sortedWeights.length - 2] : null;
  const firstWeight = sortedWeights[0] || null;

  const weightStats = useMemo(() => {
    if (!latestWeight) {
      return {
        latest: null,
        changeFromPrevious: null,
        changePctFromStart: null,
      };
    }

    const latest = Number(latestWeight.weight);
    const previous = previousWeight ? Number(previousWeight.weight) : null;
    const start = firstWeight ? Number(firstWeight.weight) : null;

    return {
      latest,
      changeFromPrevious: previous !== null ? Math.round((latest - previous) * 10) / 10 : null,
      changePctFromStart:
        start !== null && start !== 0
          ? Math.round((((latest - start) / start) * 100) * 10) / 10
          : null,
    };
  }, [latestWeight, previousWeight, firstWeight]);

  const chartData = sortedWeights.map((item) => ({
    date: item.date.slice(5),
    weight: Number(item.weight),
  }));

  const fastingPreview = calculateFastingHours(
    entryForm.eatingEndTime,
    entryForm.eatingStartTimeNextDay
  );

  function addEntry(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!entryForm.date || !entryForm.eatingEndTime || !entryForm.eatingStartTimeNextDay) return;

    const fastingHours = calculateFastingHours(
      entryForm.eatingEndTime,
      entryForm.eatingStartTimeNextDay
    );

    const newEntry: FastingEntry = {
      id: makeId(),
      date: entryForm.date,
      eatingEndTime: entryForm.eatingEndTime,
      eatingStartTimeNextDay: entryForm.eatingStartTimeNextDay,
      fastingHours,
      targetMet: isTargetMet(entryForm.eatingEndTime),
      failedAfter19: isAfter19(entryForm.eatingEndTime),
      foodNotes: entryForm.foodNotes,
      comment: entryForm.comment,
      createdAt: new Date().toISOString(),
    };

    setEntries((prev) => {
      const withoutSameDate = prev.filter((item) => item.date !== newEntry.date);
      return [...withoutSameDate, newEntry];
    });

    setEntryForm((prev) => ({ ...prev, foodNotes: "", comment: "" }));
  }

  function addWeight(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!weightForm.date || !weightForm.weight) return;

    const newWeight: WeightEntry = {
      id: makeId(),
      date: weightForm.date,
      weight: Number(weightForm.weight),
      createdAt: new Date().toISOString(),
    };

    setWeights((prev) => {
      const withoutSameDate = prev.filter((item) => item.date !== newWeight.date);
      return [...withoutSameDate, newWeight].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );
    });

    setWeightForm((prev) => ({ ...prev, weight: "" }));
  }

  function deleteEntry(id: string) {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  }

  function deleteWeight(id: string) {
    setWeights((prev) => prev.filter((item) => item.id !== id));
  }

  function seedDemoData() {
    const demoEntries: FastingEntry[] = [
      { date: "2026-03-18", eatingEndTime: "18:55", eatingStartTimeNextDay: "11:30", foodNotes: "Kana, riis, kohv", comment: "Hea päev" },
      { date: "2026-03-19", eatingEndTime: "19:20", eatingStartTimeNextDay: "10:30", foodNotes: "Wrap, jogurt", comment: "Õhtul libastus" },
      { date: "2026-03-20", eatingEndTime: "18:40", eatingStartTimeNextDay: "13:10", foodNotes: "Salat, muna", comment: "Pikem paus" },
      { date: "2026-03-21", eatingEndTime: "19:00", eatingStartTimeNextDay: "11:00", foodNotes: "Supp, puuvili", comment: "Täpselt piiri peal" },
      { date: "2026-03-22", eatingEndTime: "18:30", eatingStartTimeNextDay: "12:45", foodNotes: "Kala, köögiviljad", comment: "Tugev päev" },
      { date: "2026-03-23", eatingEndTime: "20:05", eatingStartTimeNextDay: "10:00", foodNotes: "Pitsa", comment: "Feil" },
      { date: "2026-03-24", eatingEndTime: "18:50", eatingStartTimeNextDay: "11:15", foodNotes: "Kana, salat", comment: "Stabiilne" },
    ].map((item) => ({
      id: makeId(),
      ...item,
      fastingHours: calculateFastingHours(item.eatingEndTime, item.eatingStartTimeNextDay),
      targetMet: isTargetMet(item.eatingEndTime),
      failedAfter19: isAfter19(item.eatingEndTime),
      createdAt: new Date().toISOString(),
    }));

    const demoWeights: WeightEntry[] = [
      { id: makeId(), date: "2026-03-01", weight: 96.2, createdAt: new Date().toISOString() },
      { id: makeId(), date: "2026-03-08", weight: 95.4, createdAt: new Date().toISOString() },
      { id: makeId(), date: "2026-03-15", weight: 94.9, createdAt: new Date().toISOString() },
      { id: makeId(), date: "2026-03-22", weight: 94.2, createdAt: new Date().toISOString() },
    ];

    setEntries(demoEntries);
    setWeights(demoWeights);
  }

  function clearAllData() {
    setEntries([]);
    setWeights([]);
    localStorage.removeItem(STORAGE_KEYS.fasting);
    localStorage.removeItem(STORAGE_KEYS.weights);
    setConfirmClear(false);
  }

  return (
    <div className="page">
      <div className="container">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="hero"
        >
          <div>
            <div className="kicker">Fasting tracker</div>
            <h1 className="title">Paastumise ja kaalu jälgija</h1>
            <p className="subtitle">
              Tume ja lihtne tööriist, et hoida söömisaken kontrolli all, näha nädala distsipliini ja jälgida kaalu suunda.
            </p>
          </div>

          <div className="actions">
            <button className="button" onClick={seedDemoData}>Demo andmed</button>
            <button className="button primary" onClick={() => setConfirmClear((v) => !v)}>
              Tühjenda kõik
            </button>
          </div>
        </motion.div>

        {confirmClear ? (
          <div className="card pad" style={{ marginBottom: 20 }}>
            <div className="metric-label">Kustuta kõik andmed?</div>
            <div className="metric-sub" style={{ marginBottom: 12 }}>
              See eemaldab kõik päevakirjed ja kaaluandmed sellest brauserist.
            </div>
            <div className="actions">
              <button className="button" onClick={() => setConfirmClear(false)}>Sulge</button>
              <button className="button warn" onClick={clearAllData}>Jah, kustuta</button>
            </div>
          </div>
        ) : null}

        <div className="grid-5">
          <MetricCard
            title="Viimane paast"
            value={latestEntry ? formatHours(latestEntry.fastingHours) : "-"}
            subvalue={latestEntry ? `Kirje: ${latestEntry.date}` : "Lisa esimene kirje"}
            tone={latestEntry?.fastingHours && latestEntry.fastingHours >= 18 ? "good" : "default"}
          />
          <MetricCard
            title="Selle nädala edu"
            value={`${weeklyStats.successPct}%`}
            subvalue={`${weeklyStats.successful} / ${weeklyStats.total} päeva enne 19:00`}
            tone={weeklyStats.successPct >= 70 ? "good" : "default"}
          />
          <MetricCard
            title="Selle nädala feil"
            value={`${weeklyStats.failPct}%`}
            subvalue={`${weeklyStats.failed} päeva pärast 19:00`}
            tone={weeklyStats.failPct > 30 ? "warn" : "default"}
          />
          <MetricCard
            title="Pikim paast nädalas"
            value={weeklyStats.total ? formatHours(weeklyStats.longestFast) : "-"}
            subvalue={weeklyStats.hasLongFast ? "18h eesmärk tehtud" : "18h eesmärk tegemata"}
            tone={weeklyStats.hasLongFast ? "good" : "default"}
          />
          <MetricCard
            title="Viimane kaalumuutus"
            value={
              weightStats.changeFromPrevious === null
                ? "-"
                : `${weightStats.changeFromPrevious > 0 ? "+" : ""}${weightStats.changeFromPrevious} kg`
            }
            subvalue={
              weightStats.changePctFromStart === null
                ? "Lisa kaaluandmed"
                : `Algusest ${weightStats.changePctFromStart > 0 ? "+" : ""}${weightStats.changePctFromStart}%`
            }
            tone={weightStats.changeFromPrevious !== null && weightStats.changeFromPrevious < 0 ? "good" : "default"}
          />
        </div>

        <div className="grid-main">
          <div className="card pad">
            <h2 className="card-title">Nädala kokkuvõte</h2>
            <div className="stat-grid-2">
              <div className="soft-panel">
                <div className="progress-row"><span>Eesmärgis püsimine</span><span>{weeklyStats.successPct}%</span></div>
                <div className="progress"><span style={{ width: `${weeklyStats.successPct}%` }} /></div>
                <div className="metric-sub">{weeklyStats.successful} edukat päeva sellest nädalast.</div>
              </div>
              <div className="soft-panel">
                <div className="progress-row"><span>Pärast 19:00 söömine</span><span>{weeklyStats.failPct}%</span></div>
                <div className="progress"><span style={{ width: `${weeklyStats.failPct}%` }} /></div>
                <div className="metric-sub">{weeklyStats.failed} päeva läks üle soovitud piiri.</div>
              </div>
            </div>
            <div className="stat-grid-3">
              <div className="soft-panel"><div className="metric-label">Keskmine paast</div><div className="metric-value" style={{ fontSize: 28 }}>{weeklyStats.total ? formatHours(weeklyStats.avgFast) : "-"}</div></div>
              <div className="soft-panel"><div className="metric-label">18h paastud</div><div className="metric-value" style={{ fontSize: 28 }}>{weeklyStats.longFastCount}</div></div>
              <div className="soft-panel"><div className="metric-label">Selle nädala kirjed</div><div className="metric-value" style={{ fontSize: 28 }}>{weeklyStats.total}</div></div>
            </div>
          </div>

          <div className="card pad">
            <h2 className="card-title">Kaalu trend</h2>
            <div className="inline-stat">
              <div className="soft-panel"><div className="metric-label">Viimane kaal</div><div className="metric-value" style={{ fontSize: 28 }}>{weightStats.latest ?? "-"}{weightStats.latest ? " kg" : ""}</div></div>
              <div className="soft-panel"><div className="metric-label">Eelmisega võrreldes</div><div className="metric-value" style={{ fontSize: 28 }}>{weightStats.changeFromPrevious === null ? "-" : `${weightStats.changeFromPrevious > 0 ? "+" : ""}${weightStats.changeFromPrevious} kg`}</div></div>
              <div className="soft-panel"><div className="metric-label">Algusega võrreldes</div><div className="metric-value" style={{ fontSize: 28 }}>{weightStats.changePctFromStart === null ? "-" : `${weightStats.changePctFromStart > 0 ? "+" : ""}${weightStats.changePctFromStart}%`}</div></div>
            </div>
            <div className="chart-shell">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
                    <XAxis dataKey="date" stroke="rgba(148,163,184,0.8)" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="rgba(148,163,184,0.8)" fontSize={12} tickLine={false} axisLine={false} domain={["dataMin - 1", "dataMax + 1"]} />
                    <Tooltip
                      contentStyle={{
                        background: "#0f172a",
                        border: "1px solid rgba(255,255,255,0.1)",
                        borderRadius: 16,
                        color: "#e2e8f0",
                      }}
                    />
                    <Line type="monotone" dataKey="weight" stroke="#38bdf8" strokeWidth={3} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty">Lisa kaaluandmed, et trend tekiks.</div>
              )}
            </div>
          </div>
        </div>

        <div className="grid-2">
          <div className="card pad">
            <h2 className="card-title">Lisa päevakirje</h2>
            <form className="stack" onSubmit={addEntry}>
              <div className="form-grid-2">
                <div className="field">
                  <label>Kuupäev</label>
                  <input type="date" value={entryForm.date} onChange={(e) => setEntryForm((prev) => ({ ...prev, date: e.target.value }))} />
                </div>
                <div className="preview-card">
                  <div className="metric-label">Arvutatud paast</div>
                  <div className="metric-value" style={{ fontSize: 28 }}>{formatHours(fastingPreview)}</div>
                  <div className="small">{isTargetMet(entryForm.eatingEndTime) ? "Päev oleks eesmärgi järgi edukas" : "Päev läheks pärast 19:00 söömiseks"}</div>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label>Lõpetasin söömise</label>
                  <input type="time" value={entryForm.eatingEndTime} onChange={(e) => setEntryForm((prev) => ({ ...prev, eatingEndTime: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Alustasin järgmisel päeval söömist</label>
                  <input type="time" value={entryForm.eatingStartTimeNextDay} onChange={(e) => setEntryForm((prev) => ({ ...prev, eatingStartTimeNextDay: e.target.value }))} />
                </div>
              </div>

              <div className="field">
                <label>Mida sõin</label>
                <textarea value={entryForm.foodNotes} onChange={(e) => setEntryForm((prev) => ({ ...prev, foodNotes: e.target.value }))} placeholder="Näiteks: kana, salat, kohv" />
              </div>

              <div className="field">
                <label>Kommentaar</label>
                <textarea value={entryForm.comment} onChange={(e) => setEntryForm((prev) => ({ ...prev, comment: e.target.value }))} placeholder="Näiteks: õhtul oli raske vastu pidada" />
              </div>

              <button type="submit" className="button primary">Salvesta päevakirje</button>
            </form>
          </div>

          <div className="card pad">
            <h2 className="card-title">Lisa kaal</h2>
            <form className="stack" onSubmit={addWeight}>
              <div className="form-grid-2">
                <div className="field">
                  <label>Kuupäev</label>
                  <input type="date" value={weightForm.date} onChange={(e) => setWeightForm((prev) => ({ ...prev, date: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Kaal kilogrammides</label>
                  <input type="number" step="0.1" value={weightForm.weight} onChange={(e) => setWeightForm((prev) => ({ ...prev, weight: e.target.value }))} placeholder="Näiteks 94.2" />
                </div>
              </div>

              <button type="submit" className="button primary">Salvesta kaal</button>
            </form>

            <div className="soft-panel" style={{ marginTop: 18 }}>
              <div className="metric-label">Kaalu ajalugu</div>
              <div className="weight-list">
                {sortedWeights.length === 0 ? (
                  <div className="small">Kaaluandmeid veel pole.</div>
                ) : (
                  [...sortedWeights].reverse().map((item) => (
                    <div key={item.id} className="weight-item">
                      <div>
                        <div>{item.weight} kg</div>
                        <div className="small">{item.date}</div>
                      </div>
                      <button className="button" onClick={() => deleteWeight(item.id)}>Kustuta</button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="card pad" style={{ marginTop: 28 }}>
          <h2 className="card-title">Päevade ajalugu</h2>
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>Kuupäev</th>
                  <th>Lõpp</th>
                  <th>Algus</th>
                  <th>Paast</th>
                  <th>Staatus</th>
                  <th>Toit</th>
                  <th>Kommentaar</th>
                  <th className="row-actions">Tegevus</th>
                </tr>
              </thead>
              <tbody>
                {sortedEntries.length === 0 ? (
                  <tr><td colSpan={8} className="empty">Kirjeid veel pole. Lisa esimene päev ülalpool.</td></tr>
                ) : (
                  sortedEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{entry.date}</td>
                      <td>{entry.eatingEndTime}</td>
                      <td>{entry.eatingStartTimeNextDay}</td>
                      <td>{formatHours(entry.fastingHours)}</td>
                      <td>
                        <span className={`badge ${entry.targetMet ? "good" : "warn"}`}>
                          {entry.targetMet ? "Edukalt enne 19:00" : "Pärast 19:00"}
                        </span>
                      </td>
                      <td>{entry.foodNotes || "-"}</td>
                      <td>{entry.comment || "-"}</td>
                      <td className="row-actions"><button className="button" onClick={() => deleteEntry(entry.id)}>Kustuta</button></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
