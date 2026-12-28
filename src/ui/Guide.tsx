import { TOPICS } from '../guide/topics';
import { Figure } from './Figures';
import { Drawer } from './Panels';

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
