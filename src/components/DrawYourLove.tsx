
import { useState } from "react";
import { Link } from "react-router-dom";

import DrawYourLoveBoard, {
    type DrawingStroke,
} from "./DrawYourLoveBoard";

import "./DrawYourLove.css";

type Language = "en" | "ru";

const BOARD_COLOR = "#fffdf8";

const colors = [
    "#302637",
    "#df658c",
    "#9663c7",
    "#4388dc",
    "#389c78",
    "#e9b342",
    "#e35e4f",
    "#8b6049",
];

const text = {
    en: {
        title: "Draw Your Love",
        subtitle: "A little drawing, a little guessing, a lot of love.",
        dedication: "Inspired by our first night together in Moscow. ♡",
        back: "← KEVANDRA ARCADE",
        practice: "Drawing Practice",
        brush: "Brush size",
        eraser: "Eraser",
        undo: "Undo",
        clear: "Clear",
        hint: "Draw something that makes you smile.",
    },
    ru: {
        title: "Нарисуй свою любовь",
        subtitle: "Немного рисования, немного загадок и много любви.",
        dedication: "Вдохновлено нашим первым вечером вместе в Москве. ♡",
        back: "← KEVANDRA ARCADE",
        practice: "Рисуем",
        brush: "Размер кисти",
        eraser: "Ластик",
        undo: "Отменить",
        clear: "Очистить",
        hint: "Нарисуй что-нибудь, что заставит тебя улыбнуться.",
    },
};

export default function DrawYourLove() {
    const [language, setLanguage] = useState<Language>(
        () =>
            localStorage.getItem("kevandra-draw-language") === "ru"
                ? "ru"
                : "en"
    );

    const [strokes, setStrokes] =
        useState<DrawingStroke[]>([]);

    const [color, setColor] = useState(colors[0]);

    const [brushWidth, setBrushWidth] = useState(5);

    const [erasing, setErasing] = useState(false);

    const [boardVersion, setBoardVersion] = useState(0);

    const t = text[language];

    function changeLanguage(next: Language) {
        setLanguage(next);

        localStorage.setItem(
            "kevandra-draw-language",
            next
        );
    }

    function selectColor(next: string) {
        setColor(next);
        setErasing(false);
    }

    function handleStrokeComplete(stroke: DrawingStroke) {
        setStrokes(previous => [...previous, stroke]);
    }

    function undo() {
        setStrokes(previous => previous.slice(0, -1));
    }

    function clear() {
        setStrokes([]);
        setBoardVersion(previous => previous + 1);
    }

    return (
        <main className="dyl-page">
            <div className="dyl-shell">
                <header className="dyl-header">
                    <Link to="/arcade">
                        {t.back}
                    </Link>

                    <div className="dyl-languages">
                        <button
                            type="button"
                            className={
                                language === "en"
                                    ? "active"
                                    : ""
                            }
                            onClick={() => changeLanguage("en")}
                        >
                            EN
                        </button>

                        <button
                            type="button"
                            className={
                                language === "ru"
                                    ? "active"
                                    : ""
                            }
                            onClick={() => changeLanguage("ru")}
                        >
                            RU
                        </button>
                    </div>
                </header>

                <section className="dyl-card">
                    <div className="dyl-icon">🎨</div>

                    <h1>{t.title}</h1>

                    {/* <p className="dyl-subtitle">
                        {t.subtitle}
                    </p> */}

                    <p className="dyl-dedication">
                        {t.dedication}
                    </p>
                    <div className="dyl-lobby-actions">
                        <Link
                            to="/draw-your-love/online"
                            className="dyl-primary"
                        >
                            {language === "ru"
                                ? "Играть вдвоём"
                                : "Play Together"}
                        </Link>

                        <Link
                            to="/draw-your-love/gallery"
                            className="dyl-secondary"
                        >
                            {language === "ru"
                                ? "Наши рисунки"
                                : "Our Drawings"}
                        </Link>
                    </div>

                    <h2>{t.practice}</h2>

                    <div className="dyl-board">
                        <DrawYourLoveBoard
                            key={boardVersion}
                            strokes={strokes}
                            color={
                                erasing
                                    ? BOARD_COLOR
                                    : color
                            }
                            brushWidth={
                                erasing
                                    ? Math.max(brushWidth, 15)
                                    : brushWidth
                            }
                            enabled={true}
                            onStrokeComplete={handleStrokeComplete}
                        />
                    </div>

                    <div className="dyl-palette">
                        {colors.map(item => (
                            <button
                                key={item}
                                type="button"
                                className={
                                    !erasing && color === item
                                        ? "dyl-color selected"
                                        : "dyl-color"
                                }
                                style={{
                                    backgroundColor: item,
                                }}
                                aria-label={item}
                                aria-pressed={
                                    !erasing && color === item
                                }
                                onClick={() => selectColor(item)}
                            />
                        ))}
                    </div>

                    <div className="dyl-brush">
                        <label htmlFor="dyl-brush-size">
                            {t.brush}
                        </label>

                        <input
                            id="dyl-brush-size"
                            type="range"
                            min={2}
                            max={25}
                            value={brushWidth}
                            onChange={event =>
                                setBrushWidth(
                                    Number(event.target.value)
                                )
                            }
                        />

                        <div className="dyl-brush-preview">
                            <span
                                style={{
                                    width: brushWidth,
                                    height: brushWidth,
                                    backgroundColor: color,
                                }}
                            />
                        </div>
                    </div>

                    <div className="dyl-tools">
                        <button
                            type="button"
                            className={erasing ? "active" : ""}
                            aria-pressed={erasing}
                            onClick={() =>
                                setErasing(previous => !previous)
                            }
                        >
                            🧽 {t.eraser}
                        </button>

                        <button
                            type="button"
                            disabled={strokes.length === 0}
                            onClick={undo}
                        >
                            ↶ {t.undo}
                        </button>

                        <button
                            type="button"
                            onClick={clear}
                        >
                            ✕ {t.clear}
                        </button>
                    </div>

                    {/* <p className="dyl-hint">
                        {t.hint}
                    </p> */}
                </section>
            </div>
        </main>
    );
}
