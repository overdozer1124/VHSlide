import { useEffect, useRef } from "react";
import { ArrowRight, BookOpen, LayoutGrid } from "lucide-react";
import { introFeatures, introImages, introSteps } from "./introContent";

/** Covers the app, which stays loaded (and inert) underneath. */
export function IntroPage({ onOpen }: { onOpen: () => void }) {
  const page = useRef<HTMLElement>(null);
  // The page scrolls by itself, so the keyboard needs focus inside it.
  useEffect(() => page.current?.focus(), []);
  return (
    <main
      ref={page}
      className="intro-page"
      tabIndex={-1}
      aria-label="VHSlideの紹介"
    >
      <section className="intro-hero">
        <h1 className="brand">
          <span className="brand-icon" aria-hidden="true">
            <LayoutGrid size={22} />
          </span>
          VH<span>Slide</span>
        </h1>
        <p className="intro-lead">
          授業のスライドを、
          <wbr />
          みんなで作る・集める・発表する
        </p>
        <div className="intro-actions">
          <button className="button primary" onClick={onOpen}>
            アプリを開く
            <ArrowRight size={18} aria-hidden="true" />
          </button>
          <a
            className="button outline"
            href="./manual/"
            target="_blank"
            rel="noopener"
          >
            <BookOpen size={18} aria-hidden="true" />
            使い方マニュアル
          </a>
        </div>
      </section>
      <section className="intro-section" aria-labelledby="intro-screens">
        <h2 id="intro-screens">画面のイメージ</h2>
        <div className="intro-screens">
          {introImages.map((image) => (
            <figure key={image.src}>
              <img
                src={`./${image.src}`}
                alt={image.alt}
                width={1400}
                height={787}
              />
              <figcaption>
                <strong>{image.title}</strong>
                {image.text}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
      <section className="intro-section" aria-labelledby="intro-features">
        <h2 id="intro-features">できること</h2>
        <ul className="intro-features">
          {introFeatures.map((feature) => (
            <li key={feature.title}>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="intro-section" aria-labelledby="intro-steps">
        <h2 id="intro-steps">はじめかた</h2>
        <ol className="intro-steps">
          {introSteps.map((step, index) => (
            <li key={step.title}>
              <span className="intro-step-number" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
      <footer className="intro-footer">VHSlide</footer>
    </main>
  );
}
