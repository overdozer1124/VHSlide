import { useEffect, useRef } from "react";
import {
  ArrowDown,
  ArrowRight,
  Blend,
  BookOpen,
  ClipboardCheck,
  LayoutGrid,
  NotebookText,
  Presentation,
  Type,
  Users,
} from "lucide-react";
import {
  introClosing,
  introFeatures,
  introHero,
  introImages,
  introMap,
  introScreensTitle,
  introSteps,
  introStepsTitle,
} from "./introContent";

/** In the order of introFeatures. */
const featureIcons = [
  Presentation,
  ClipboardCheck,
  Blend,
  Users,
  Type,
  NotebookText,
];
const navigation = [
  ["intro-screens", "画面のイメージ"],
  ["intro-features", "できること"],
  ["intro-steps", "はじめかた"],
] as const;

/** Scrolls inside the page; a "#..." link would change the app's URL. */
function goToSection(id: string) {
  const section = document.getElementById(id);
  if (!section) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  section.scrollIntoView({
    behavior: still ? "auto" : "smooth",
    block: "start",
  });
  section.focus({ preventScroll: true });
}
function ManualLink({ className }: { className: string }) {
  return (
    <a className={className} href="./manual/" target="_blank" rel="noopener">
      使い方マニュアル
    </a>
  );
}
function IntroActions({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="intro-actions">
      <button className="button intro-button-light" onClick={onOpen}>
        アプリを開く
        <ArrowRight size={18} aria-hidden="true" />
      </button>
      <a
        className="button intro-button-ghost"
        href="./manual/"
        target="_blank"
        rel="noopener"
      >
        <BookOpen size={18} aria-hidden="true" />
        使い方マニュアル
      </a>
    </div>
  );
}
/** The picture of the whole map in the hero, drawn with HTML and CSS only. */
function MapPicture() {
  return (
    <figure className="intro-map" aria-label={introMap.label}>
      <div className="intro-map-grid" aria-hidden="true">
        <span />
        {introMap.columns.map((column, index) => (
          <span key={column} className="intro-map-column">
            <b>0{index + 1}</b> {column}
          </span>
        ))}
        {introMap.rows.map((row, rowIndex) => [
          <span key={row} className="intro-map-row">
            {row}
          </span>,
          ...introMap.columns.map((column, columnIndex) => (
            <span
              key={`${row}-${column}`}
              className={
                rowIndex === 0 && columnIndex === 1
                  ? "intro-map-slide is-current"
                  : "intro-map-slide"
              }
            >
              <i />
              <i />
              <i />
            </span>
          )),
        ])}
      </div>
      <figcaption>
        <span>
          <ArrowRight size={18} aria-hidden="true" />
          {introMap.across}
        </span>
        <span>
          <ArrowDown size={18} aria-hidden="true" />
          {introMap.down}
        </span>
      </figcaption>
    </figure>
  );
}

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
      <header className="intro-bar">
        <div className="intro-inner">
          <div className="brand">
            <span className="brand-icon" aria-hidden="true">
              <LayoutGrid size={22} />
            </span>
            VH<span>Slide</span>
          </div>
          <nav className="intro-nav" aria-label="ページ内の移動">
            {navigation.map(([id, label]) => (
              <button key={id} onClick={() => goToSection(id)}>
                {label}
              </button>
            ))}
            <ManualLink className="intro-nav-link" />
          </nav>
          <button className="button primary" onClick={onOpen}>
            アプリを開く
          </button>
        </div>
      </header>
      <section className="intro-hero" aria-labelledby="intro-title">
        <div className="intro-inner">
          <div className="intro-hero-text">
            <p className="intro-label">{introHero.label}</p>
            <h1 id="intro-title">{introHero.title}</h1>
            <p className="intro-lead">{introHero.text}</p>
            <IntroActions onOpen={onOpen} />
            <p className="intro-note">{introHero.note}</p>
          </div>
          <MapPicture />
        </div>
      </section>
      <section
        id="intro-screens"
        className="intro-section"
        tabIndex={-1}
        aria-labelledby="intro-screens-title"
      >
        <div className="intro-inner">
          <p className="intro-eyebrow" lang="en">
            SCREENS
          </p>
          <h2 id="intro-screens-title">{introScreensTitle}</h2>
          <ol className="intro-screens">
            {introImages.map((image, index) => (
              <li key={image.src}>
                <div>
                  <span className="intro-screen-number" aria-hidden="true">
                    0{index + 1}
                  </span>
                  <h3>{image.title}</h3>
                  <p>{image.text}</p>
                </div>
                <img
                  src={`./${image.src}`}
                  alt={image.alt}
                  width={1400}
                  height={787}
                />
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section
        id="intro-features"
        className="intro-section is-white"
        tabIndex={-1}
        aria-labelledby="intro-features-title"
      >
        <div className="intro-inner">
          <p className="intro-eyebrow" lang="en">
            FEATURES
          </p>
          <h2 id="intro-features-title">できること</h2>
          <ul className="intro-features">
            {introFeatures.map((feature, index) => {
              const Icon = featureIcons[index];
              return (
                <li key={feature.title}>
                  <span className="intro-feature-icon" aria-hidden="true">
                    <Icon size={22} />
                  </span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
      <section
        id="intro-steps"
        className="intro-section is-white"
        tabIndex={-1}
        aria-labelledby="intro-steps-title"
      >
        <div className="intro-inner">
          <p className="intro-eyebrow" lang="en">
            GET STARTED
          </p>
          <h2 id="intro-steps-title">{introStepsTitle}</h2>
          <ol className="intro-steps">
            {introSteps.map((step, index) => (
              <li key={step.title}>
                <span className="intro-step-number" aria-hidden="true">
                  {index + 1}
                </span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="intro-closing">
            <div>
              <h2>{introClosing.title}</h2>
              <p>{introClosing.text}</p>
            </div>
            <IntroActions onOpen={onOpen} />
          </div>
        </div>
      </section>
      <footer className="intro-footer">
        <div className="intro-inner">
          <div className="brand">
            VH<span>Slide</span>
          </div>
          <div className="intro-footer-links">
            <ManualLink className="quiet" />
            <button className="quiet" onClick={onOpen}>
              アプリを開く
            </button>
          </div>
        </div>
      </footer>
    </main>
  );
}
