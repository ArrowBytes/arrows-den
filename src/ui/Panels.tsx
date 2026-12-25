import { useEffect, useRef, useState, type ReactNode } from 'react';
import { makeRng } from '../physics';
import { clearAll } from '../state/storage';
import { encodeLayout, loadLayouts, mirror, randomLayout, saveLayouts } from '../state/layouts';
import { addBall, newRack, nextSeed, removeBall, setLayout, setPanel, useSession } from '../state/session';
import {
  AID_KEYS,
  AID_LABELS,
  DEFAULT_SETTINGS,
  SKILLS,
  useSettings,
  world,
  type Settings,
  type Skill,
} from '../state/settings';
import { BallIcon, IconClose } from './icons';
import { SHORTCUTS } from './keys';

export function Drawer({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    // A lesson or drill that just started wants the keys on the table.
    return () => {
      if (!useSession.getState().training) from?.focus?.();
    };
  }, []);
  return (
    <aside
      ref={ref}
      tabIndex={-1}
      aria-label={title}
      className={`surface pointer-events-auto absolute inset-y-3 right-3 z-30 flex flex-col outline-none max-sm:inset-x-2 max-sm:inset-y-2 ${wide ? 'w-[30rem]' : 'w-96'} max-w-[calc(100vw-1rem)] max-sm:w-auto`}
    >
      <div className="flex items-center justify-between px-5 pt-4 pb-2">
        <h2 className="font-serif text-[22px] font-medium">{title}</h2>
        <button className="btn btn-quiet px-2" onClick={() => setPanel('none')}>
          <IconClose />
          <span className="sr-only">Close</span>
        </button>
      </div>
      <div className="scroll flex-1 px-5 pb-6">{children}</div>
    </aside>
  );
}

const Row = ({ label, children, note }: { label: string; children: ReactNode; note?: string }) => (
  <label className="flex flex-col gap-1 py-2">
    <span className="flex items-center justify-between gap-4">
      <span>{label}</span>
      {children}
    </span>
    {note && <span className="text-[12px] text-soft">{note}</span>}
  </label>
);
function Choice<K extends keyof Settings>({
  k,
  label,
  options,
  note,
}: {
  k: K;
  label: string;
  options: [Settings[K] & (string | number), string][];
  note?: string;
}) {
  const v = useSettings((s) => s[k]) as string | number;
  const set = useSettings((s) => s.set);
  return (
    <Row label={label} note={note}>
      <select
        value={v}
        onChange={(e) =>
          set({ [k]: typeof v === 'number' ? +e.target.value : e.target.value } as Partial<Settings>)
        }
      >
        {options.map(([o, l]) => (
          <option key={o} value={o}>
            {l}
          </option>
        ))}
      </select>
    </Row>
  );
}
function Slide({
  k,
  label,
  min,
  max,
  step,
  words,
  note,
}: {
  k: 'muRoll' | 'eCushion' | 'ballFriction' | 'effects' | 'ambience';
  label: string;
  min: number;
  max: number;
  step: number;
  words: [string, string];
  note?: string;
}) {
  const v = useSettings((s) => s[k]);
  const set = useSettings((s) => s.set);
  return (
    <div className="py-2">
      <div className="flex justify-between">
        <span>{label}</span>
        {v !== DEFAULT_SETTINGS[k] && (
          <button
            className="text-[12px] text-brass underline underline-offset-2"
            onClick={() => set({ [k]: DEFAULT_SETTINGS[k] })}
          >
            Default
          </button>
        )}
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={v}
        onChange={(e) => set({ [k]: +e.target.value })}
      />
      <div className="-mt-1 flex justify-between text-[12px] text-soft">
        <span>{words[0]}</span>
        <span>{words[1]}</span>
      </div>
      {note && <p className="mt-1 text-[12px] text-soft">{note}</p>}
    </div>
  );
}
export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t border-line py-3 first:border-0">
    <h3 className="pb-1 font-serif text-[17px] font-medium text-brass">{title}</h3>
    {children}
  </section>
);

/** Lag test: how far a ball rolls after a known start gives the cloth's rolling resistance. */
function MatchTable() {
  const [secs, setSecs] = useState('');
  const set = useSettings((s) => s.set);
  const size = useSettings((s) => s.tableSize);
  const { table, p } = world();
  const far = table.L * 0.75;
  // A rolling ball that covers distance d and stops in t seconds decelerates at 2d/t^2 = mu g.
  const t = parseFloat(secs);
  const mu = (2 * far) / (t * t * p.g);
  const ok = Number.isFinite(mu) && mu >= 0.004 && mu <= 0.02;
  return (
    <div className="rounded border border-line p-3 text-[13px]">
      <h4 className="font-medium">Match my table</h4>
      <p className="mt-1 text-soft">
        On your {size.replace('ft', '-foot')} table, roll a ball softly from the head string so it just dies
        at the foot rail, without touching it. Time it from the moment it crosses the head string until it
        stops.
      </p>
      <div className="mt-2 flex items-center gap-2">
        <input
          type="text"
          inputMode="decimal"
          className="w-24"
          placeholder="Seconds"
          aria-label="Seconds until the ball stopped"
          value={secs}
          onChange={(e) => setSecs(e.target.value.replace(',', '.'))}
        />
        <button className="btn" disabled={!ok} onClick={() => set({ muRoll: mu })}>
          Set cloth speed
        </button>
      </div>
      {secs && !ok && (
        <p className="mt-2 text-foul">
          That time does not fit a normal cloth. Expect roughly{' '}
          {Math.sqrt((2 * far) / (0.016 * p.g)).toFixed(1)} to{' '}
          {Math.sqrt((2 * far) / (0.005 * p.g)).toFixed(1)} seconds.
        </p>
      )}
      {ok && (
        <p className="num mt-2 text-soft">
          Rolling resistance {mu.toFixed(4)}: {mu < 0.0085 ? 'fast' : mu > 0.0125 ? 'slow' : 'medium'} cloth.
        </p>
      )}
    </div>
  );
}

export function SettingsPanel() {
  const s = useSettings();
  const [sure, setSure] = useState(false);
  return (
    <Drawer title="Settings">
      <Section title="Aiming aids">
        <div className="flex flex-wrap gap-1 py-1" role="group" aria-label="Assist preset">
          {(
            [
              ['full', 'Full'],
              ['partial', 'Ghost ball only'],
              ['none', 'None'],
              ['reveal', 'Reveal after shot'],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              className={`btn ${s.preset === k ? 'on border-brass' : ''}`}
              aria-pressed={s.preset === k}
              onClick={() => s.setPreset(k)}
            >
              {l}
            </button>
          ))}
        </div>
        {AID_KEYS.map((k) => (
          <label key={k} className="flex min-h-9 items-center gap-3">
            <input
              type="checkbox"
              className="size-4 accent-[#d3a95c]"
              checked={s.aids[k]}
              onChange={() => s.toggleAid(k)}
            />
            {AID_LABELS[k]}
          </label>
        ))}
        <Choice
          k="skill"
          label="Your level"
          options={(Object.keys(SKILLS) as Skill[]).map((k) => [k, SKILLS[k].label])}
          note="Sets the random error used for the landing area and by the coach."
        />
      </Section>
      <Section title="Table">
        <Choice
          k="tableSize"
          label="Size"
          options={[
            ['9ft', '9-foot'],
            ['8ft', '8-foot'],
            ['7ft', '7-foot'],
          ]}
          note="Changing the size starts a new rack."
        />
        <Choice
          k="pockets"
          label="Pockets"
          options={[
            ['forgiving', 'Forgiving'],
            ['standard', 'Standard'],
            ['tight', 'Tight'],
          ]}
        />
        <Slide
          k="muRoll"
          label="Cloth speed"
          min={0.005}
          max={0.016}
          step={0.0002}
          words={['Fast', 'Slow']}
        />
        <MatchTable />
        <Slide
          k="eCushion"
          label="Cushion liveliness"
          min={0.8}
          max={1}
          step={0.005}
          words={['Dead', 'Lively']}
        />
        <Slide
          k="ballFriction"
          label="Ball cleanliness"
          min={0.5}
          max={1.8}
          step={0.05}
          words={['Polished', 'Dirty']}
          note="Dirtier balls throw more."
        />
        <Choice
          k="shaft"
          label="Shaft"
          options={[
            ['standard', 'Standard'],
            ['low-deflection', 'Low deflection'],
          ]}
        />
      </Section>
      <Section title="Games">
        <Row label="Players">
          <select
            value={s.players}
            onChange={(e) => {
              s.set({ players: +e.target.value as 1 | 2 });
              if (useSession.getState().game) newRack();
            }}
          >
            <option value={1}>Solo</option>
            <option value={2}>Two, taking turns</option>
          </select>
        </Row>
        <Choice
          k="rackStyle"
          label="9-ball rack"
          options={[
            ['one-on-spot', '1 on the foot spot'],
            ['nine-on-spot', '9 on the foot spot'],
          ]}
          note="Current WPA rules put the 9 on the spot; many leagues use the 1. Applies from the next rack."
        />
        <label className="flex min-h-9 items-center gap-3">
          <input
            type="checkbox"
            className="size-4 accent-[#d3a95c]"
            checked={s.threeBallRule}
            onChange={() => s.set({ threeBallRule: !s.threeBallRule })}
          />
          Three-ball break rule (two players)
        </label>
      </Section>
      <Section title="View and sound">
        <Choice
          k="lighting"
          label="Lighting"
          options={[
            ['lounge', 'Late night'],
            ['bright', 'Bright practice'],
          ]}
        />
        <Choice
          k="quality"
          label="Graphics"
          options={[
            ['auto', 'Automatic'],
            ['low', 'Low'],
            ['medium', 'Medium'],
            ['high', 'High'],
          ]}
        />
        <Choice
          k="motion"
          label="Camera motion"
          options={[
            ['system', 'Follow my device'],
            ['reduced', 'Reduced'],
            ['full', 'Full'],
          ]}
        />
        <Choice
          k="units"
          label="Speed in"
          options={[
            ['mph', 'mph'],
            ['kmh', 'km/h'],
          ]}
        />
        <Choice
          k="shotMethod"
          label="Shooting"
          options={[
            ['power', 'Exact power'],
            ['stroke', 'Pull and push stroke'],
          ]}
        />
        <Slide k="effects" label="Table sounds" min={0} max={1} step={0.05} words={['Off', 'Loud']} />
        <Slide k="ambience" label="Room ambience" min={0} max={1} step={0.05} words={['Off', 'Loud']} />
      </Section>
      <Section title="Data">
        <p className="text-[13px] text-soft">Everything is stored in this browser only.</p>
        {sure ? (
          <div className="mt-2 flex items-center gap-2">
            <button
              className="btn text-foul"
              onClick={() => {
                clearAll();
                location.reload();
              }}
            >
              Erase settings, layouts and progress
            </button>
            <button className="btn btn-quiet" onClick={() => setSure(false)}>
              Keep
            </button>
          </div>
        ) : (
          <button className="btn mt-2" onClick={() => setSure(true)}>
            Clear all data
          </button>
        )}
        <p className="mt-4 text-[13px]">
          <a
            className="text-brass underline underline-offset-2"
            href="/licences.txt"
            target="_blank"
            rel="noreferrer"
          >
            Fonts and open-source licences
          </a>
        </p>
      </Section>
    </Drawer>
  );
}

export function LayoutsPanel() {
  const mode = useSession((s) => s.mode);
  const balls = useSession((s) => s.balls);
  const [list, setList] = useState(loadLayouts);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const store = (l: typeof list): void => {
    setList(l);
    saveLayouts(l);
  };
  const share = async (): Promise<void> => {
    const url = `${location.origin}${location.pathname}#t=${encodeLayout(balls, world().table)}`;
    try {
      await navigator.clipboard.writeText(url);
      setNote('Link copied.');
    } catch {
      history.replaceState(null, '', url);
      setNote('Copy the link from the address bar.');
    }
  };
  const random = (n: number): void => {
    const rng = makeRng(nextSeed());
    const { table, p } = world();
    setLayout(randomLayout([0, ...Array.from({ length: n }, (_, i) => i + 1)], table, p, rng));
  };
  return (
    <Drawer title="Layouts">
      <Section title="This table">
        <div className="flex flex-wrap gap-2 py-1">
          <button className="btn" onClick={() => void share()}>
            Copy share link
          </button>
          <button className="btn" onClick={() => setLayout(mirror(balls))}>
            Mirror
          </button>
          <button className="btn" onClick={() => random(3)}>
            Random, 3 balls
          </button>
          <button className="btn" onClick={() => random(9)}>
            Random, 9 balls
          </button>
        </div>
        <p role="status" className="min-h-5 text-[13px] text-good">
          {note}
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) {
              store([{ name: name.trim(), balls }, ...list.filter((l) => l.name !== name.trim())]);
              setName('');
            }
          }}
        >
          <input
            type="text"
            className="min-w-0 flex-1"
            maxLength={60}
            placeholder="Name this layout"
            aria-label="Layout name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="btn" disabled={!name.trim()}>
            Save
          </button>
        </form>
        <p className="mt-2 text-[12px] text-soft">
          Mirroring, random tables and saved layouts open in free practice.
        </p>
      </Section>
      <Section title="Balls">
        {mode === 'practice' ? (
          <>
            <p className="pb-2 text-[13px] text-soft">
              Tap to add or remove. Drag balls on the table to place them.
            </p>
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: 15 }, (_, i) => i + 1).map((id) => {
                const on = balls.some((b) => b.id === id);
                return (
                  <button
                    key={id}
                    className="grid size-11 place-items-center rounded hover:bg-white/10"
                    aria-pressed={on}
                    aria-label={`${on ? 'Remove' : 'Add'} the ${id} ball`}
                    onClick={() => (on ? removeBall(id) : addBall(id))}
                  >
                    <BallIcon id={id} size={28} dim={!on} />
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <button className="btn" onClick={() => setLayout(balls)}>
            Edit this table in free practice
          </button>
        )}
      </Section>
      <Section title="Saved">
        {list.length === 0 && <p className="text-[13px] text-soft">Nothing saved yet.</p>}
        <ul>
          {list.map((l) => (
            <li key={l.name} className="flex items-center justify-between gap-2 py-1">
              <button
                className="min-h-9 flex-1 truncate text-left hover:text-brass"
                onClick={() => setLayout(l.balls)}
              >
                {l.name}
              </button>
              <span className="num text-[12px] text-soft">{l.balls.length - 1} balls</span>
              <button className="btn btn-quiet px-2" onClick={() => store(list.filter((q) => q !== l))}>
                <IconClose />
                <span className="sr-only">Delete {l.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>
    </Drawer>
  );
}

export const ShortcutsPanel = () => (
  <Drawer title="Controls">
    <Section title="Mouse and touch">
      <ul className="space-y-1.5 text-[14px]">
        <li>Drag to turn the aim. Slow drags are finer. Hold Shift for hundredths of a degree.</li>
        <li>Tap a ball or the cloth to aim there.</li>
        <li>Right-drag, or two fingers, to look around. Scroll or pinch to move closer.</li>
        <li>Drag the cue ball when it is in hand. In practice, drag any ball.</li>
      </ul>
    </Section>
    <Section title="Keyboard">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
        {SHORTCUTS.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-brass">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Section>
  </Drawer>
);
