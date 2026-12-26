import { useMemo, useRef, useState } from 'react';
import { POCKET_NAMES, capital } from '../coach/names';
import { DRILLS } from '../lessons/drills';
import { TOPICS } from '../lessons/topics';
import {
  clearProgress,
  exportProgress,
  importProgress,
  suggestDrill,
  summarise,
  useProgress,
  type Bucket,
} from '../state/progress';
import { useSession } from '../state/session';
import {
  currentItem,
  drillOf,
  leaveTraining,
  next,
  score,
  showDemo,
  startDrill,
  useTraining,
} from '../state/training';
import { Figure } from './Figures';
import { IconClose } from './icons';
import { Drawer, Section } from './Panels';

/** Everything worth knowing about the game, to look up when you want it. */
export function InfoPanel() {
  return (
    <Drawer title="Pool guide" wide>
      {TOPICS.map((g) => (
        <section key={g.title} className="mb-5">
          <h3 className="font-serif text-[17px] font-medium text-brass">{g.title}</h3>
          {g.topics.map((t) => (
            <details key={t.id} name="guide" className="border-t border-line">
              <summary className="min-h-11 cursor-pointer py-3 hover:text-brass">{t.title}</summary>
              <div className="pb-4">
                {t.figure && <Figure id={t.figure} />}
                {t.text.map((x) => (
                  <p key={x.slice(0, 20)} className="mt-2 leading-relaxed">
                    {x}
                  </p>
                ))}
              </div>
            </details>
          ))}
        </section>
      ))}
    </Drawer>
  );
}

export function DrillsPanel() {
  const best = useProgress((s) => s.drills);
  const hint = useSuggestion();
  return (
    <Drawer title="Drills">
      <Suggestion s={hint} />
      {DRILLS.map((d) => (
        <section key={d.id} className="border-t border-line py-3">
          <h3 className="font-serif text-[17px] font-medium">{d.title}</h3>
          <p className="mt-0.5 text-[13px]">{d.goal}</p>
          <p className="mt-0.5 text-[12px] text-soft">{d.scoring}</p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {d.levels.map((l, k) => {
              const b = best[`${d.id}:${k}`];
              return (
                <button
                  key={k}
                  className="btn h-auto flex-col gap-0 px-1 py-1.5 text-center leading-tight"
                  onClick={() => startDrill(d.id, k)}
                >
                  {l.name}
                  <span className="num text-[11px] font-normal text-soft">
                    {b ? `Best ${b.best}/${b.of}` : 'Not tried'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </Drawer>
  );
}

function useSuggestion() {
  const shots = useProgress((s) => s.shots);
  const drills = useProgress((s) => s.drills);
  return useMemo(() => suggestDrill(summarise(shots.slice(-400), POCKET_NAMES), drills), [shots, drills]);
}
function Suggestion({ s }: { s: ReturnType<typeof suggestDrill> }) {
  const d = DRILLS.find((q) => q.id === s.drill)!;
  return (
    <div className="mb-3">
      <p className="text-[13px] text-soft">{s.why}</p>
      <button className="btn btn-brass mt-2" onClick={() => startDrill(d.id, s.level)}>
        {d.title}: {d.levels[s.level]!.name}
      </button>
    </div>
  );
}

const pct = (b: { made: number; n: number }): number => Math.round((100 * b.made) / b.n);
function Rates({ title, rows }: { title: string; rows: Bucket[] }) {
  const used = rows.filter((r) => r.n > 0);
  if (!used.length) return null;
  return (
    <Section title={title}>
      <table className="num w-full text-[13px]">
        <thead className="sr-only">
          <tr>
            <th>Group</th>
            <th>Success rate</th>
            <th>Made</th>
          </tr>
        </thead>
        <tbody>
          {used.map((r) => (
            <tr key={r.label} title={`${r.label}: ${r.made} of ${r.n}`} className="hover:bg-white/5">
              <th scope="row" className="w-36 py-1 pr-2 text-left font-normal">
                {r.label}
              </th>
              <td className="py-1">
                <span className="flex items-center gap-2">
                  <span className="h-2 flex-1 rounded-r bg-white/10">
                    <span className="block h-2 rounded-r bg-brass" style={{ width: `${pct(r)}%` }} />
                  </span>
                  <span className="w-9 text-right">{pct(r)}%</span>
                </span>
              </td>
              <td className="w-14 py-1 text-right text-soft">
                {r.made}/{r.n}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

export function ProgressPanel() {
  const all = useProgress();
  const [span, setSpan] = useState<'all' | '200' | '50'>('all');
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const s = useMemo(
    () => summarise(span === 'all' ? all.shots : all.shots.slice(-Number(span)), POCKET_NAMES.map(capital)),
    [all.shots, span],
  );
  const hint = useSuggestion();
  const save = (): void => {
    const url = URL.createObjectURL(new Blob([exportProgress()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `arrows-den-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const bias = (v: number | null, pos: string, neg: string): string =>
    v === null
      ? 'Not enough shots'
      : Math.abs(v) < 0.05
        ? 'None to speak of'
        : `${Math.abs(v).toFixed(1)}° ${v > 0 ? pos : neg}`;
  return (
    <Drawer title="Progress">
      {s.n === 0 ? (
        <p className="text-soft">
          Nothing recorded yet. Every shot lined up with a pocket is counted here, in games and drills.
        </p>
      ) : (
        <>
          <div className="flex items-end justify-between gap-3">
            <p>
              <span className="block font-serif text-[38px] leading-none">
                {Math.round((100 * s.made) / s.n)}%
              </span>
              <span className="num text-[13px] text-soft">
                {s.made} of {s.n} pots made
              </span>
            </p>
            <select
              aria-label="Shots counted"
              value={span}
              onChange={(e) => setSpan(e.target.value as typeof span)}
            >
              <option value="all">All shots</option>
              <option value="200">Last 200</option>
              <option value="50">Last 50</option>
            </select>
          </div>
          <dl className="num mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
            <dt className="text-soft">Average aim error</dt>
            <dd>{s.error === null ? 'Not enough shots' : `${s.error.toFixed(2)}°`}</dd>
            <dt className="text-soft">Left or right</dt>
            <dd>{bias(s.sideBias, 'to the left', 'to the right')}</dd>
            <dt className="text-soft">Thick or thin</dt>
            <dd>{bias(s.thickBias, 'too thick', 'too thin')}</dd>
            <dt className="text-soft">Position after a pot</dt>
            <dd>{s.position.n ? `Good ${pct(s.position)}% of ${s.position.n}` : 'Not enough shots'}</dd>
          </dl>
        </>
      )}
      <Section title="Next drill">
        <Suggestion s={hint} />
      </Section>
      <Rates title="By cut angle" rows={s.byCut} />
      <Rates title="By distance" rows={s.byDistance} />
      <Rates title="By pocket" rows={s.byPocket} />
      <Rates title="By kind of shot" rows={s.byKind} />
      <Section title="Your data">
        <p className="text-[13px] text-soft">
          Kept in this browser only. Export a copy to move it to another device.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn" onClick={save}>
            Export
          </button>
          <button className="btn" onClick={() => file.current?.click()}>
            Import
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Progress file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void f.text().then((t) => setNote(importProgress(t) ?? 'Progress imported.'));
            }}
          />
          {sure ? (
            <button
              className="btn text-foul"
              onClick={() => {
                clearProgress();
                setSure(false);
                setNote('Progress cleared.');
              }}
            >
              Clear for good
            </button>
          ) : (
            <button className="btn btn-quiet" onClick={() => setSure(true)}>
              Clear
            </button>
          )}
        </div>
        <p role="status" className="mt-2 min-h-5 text-[13px]">
          {note}
        </p>
      </Section>
    </Drawer>
  );
}

/** The running drill. */
export function TrainingCard() {
  const q = useTraining();
  const phase = useSession((s) => s.phase);
  const demo = useSession((s) => s.demo);
  const drill = drillOf(q);
  if (!drill || (phase !== 'aim' && !demo)) return null;
  if (demo)
    return (
      <p className="surface w-72 max-w-full px-3 py-2 text-[13px] text-soft">
        Watch the whole table: the shot, then where the cue ball goes.
      </p>
    );
  const item = currentItem(q);
  const sc = score(q);
  const total = drill.levels[q.level]!.setups.length;
  const v = q.verdict;
  const over = v && !v.goesOn;
  return (
    <section
      aria-label="Drill"
      data-cover="side"
      className="surface scroll pointer-events-auto max-h-[calc(100dvh-10rem)] w-80 max-w-full p-4 text-[14px] short:max-h-[calc(100dvh-7rem)] short:w-72 short:p-3 stack:max-h-[34dvh] stack:w-full touch:short:max-h-[calc(100dvh-10rem)]"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-serif text-[19px] leading-snug font-medium">{drill.title}</h2>
        <button className="-mt-1 -mr-1 p-1 text-soft hover:text-paper" onClick={leaveTraining}>
          <IconClose />
          <span className="sr-only">Leave this drill</span>
        </button>
      </div>
      {q.stage === 'drill' && item && (
        <>
          <p className="num mt-1 text-[13px] text-soft">
            {total > 1 ? `${q.i + 1} of ${total}. ` : ''}Score {sc.got} of {sc.of}.
          </p>
          <p className="mt-2 text-[15px]">{item.goal.say}</p>
          {item.tip && !v && <p className="mt-1 text-[13px] text-soft">{item.tip}</p>}
          <div aria-live="polite">
            {v && (
              <p className={`mt-3 text-[15px] ${v.pass ? 'text-good' : v.goesOn ? '' : 'text-foul'}`}>
                {v.note}
              </p>
            )}
            {over && !v.pass && q.review && q.review.potted === false && (
              <p className="mt-1 text-[13px] text-soft">
                {q.review.cause} <span className="text-paper">{q.review.fix}</span>
              </p>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {over && (
              <button className="btn btn-brass" onClick={next}>
                {q.i + 1 < total ? 'Next' : 'Finish'}
              </button>
            )}
            {(!v || (over && !v.pass)) && !item.goal.run && (
              <button className="btn" onClick={() => void showDemo()} disabled={q.solving}>
                {q.solving ? 'Setting up…' : 'Show me'}
              </button>
            )}
          </div>
        </>
      )}
      {q.stage === 'done' && (
        <div className="mt-2">
          <p>
            <span className="num font-serif text-[30px] leading-none">{sc.got}</span>
            <span className="num text-soft"> of {sc.of}</span>
            {q.record && <span className="ml-2 text-good">New best</span>}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-brass" onClick={() => startDrill(q.id, q.level)}>
              Again
            </button>
            {q.level < 2 && sc.got / sc.of >= 0.7 && (
              <button className="btn" onClick={() => startDrill(q.id, q.level + 1)}>
                Next level
              </button>
            )}
            <button className="btn btn-quiet" onClick={leaveTraining}>
              Free practice
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
