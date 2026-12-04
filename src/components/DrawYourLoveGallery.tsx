
import {
    useEffect,
    useState,
} from "react";

import { Link } from "react-router-dom";

import {
    collection,
    onSnapshot,
    query,
    where,
    type Timestamp,
} from "firebase/firestore";

import {
    db,
    ensureAnonymousAuth,
} from "../lib/firebase";

import DrawYourLoveBoard, {
    type DrawingStroke,
} from "./DrawYourLoveBoard";

import "./DrawYourLove.css";

type Language = "en" | "ru";

type SavedDrawing = {
    id: string;
    artistUid: string;

    prompt: {
        en: string;
        ru: string;
    };

    strokes: DrawingStroke[];
    savedAt?: Timestamp;
};

const text = {
    en: {
        title: "Our Drawings",
        back: "← DRAW YOUR LOVE",
        loading: "Loading drawings...",
        empty: "No saved drawings yet.",
        count: "Saved drawings",
        you: "Drawn by you",
        partner: "Drawn by your partner",
        error: "Could not load the drawings.",
    },

    ru: {
        title: "Наши рисунки",
        back: "← НАРИСУЙ СВОЮ ЛЮБОВЬ",
        loading: "Загружаем рисунки...",
        empty: "Пока нет сохранённых рисунков.",
        count: "Сохранённые рисунки",
        you: "Твой рисунок",
        partner: "Рисунок твоей половинки",
        error: "Не удалось загрузить рисунки.",
    },
};

export default function DrawYourLoveGallery() {
    const [language, setLanguage] =
        useState<Language>(() =>
            localStorage.getItem(
                "kevandra-draw-language"
            ) === "ru"
                ? "ru"
                : "en"
        );

    const [uid, setUid] =
        useState<string | null>(null);

    const [drawings, setDrawings] =
        useState<SavedDrawing[]>([]);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState(false);

    const t = text[language];

    function changeLanguage(next: Language) {
        setLanguage(next);

        localStorage.setItem(
            "kevandra-draw-language",
            next
        );
    }

    useEffect(() => {
        let cancelled = false;

        let unsubscribe:
            (() => void) | undefined;

        async function connect() {
            try {
                const user =
                    await ensureAnonymousAuth();

                if (cancelled) return;

                setUid(user.uid);

                const galleryQuery = query(
                    collection(
                        db,
                        "drawYourLoveGallery"
                    ),
                    where(
                        "players",
                        "array-contains",
                        user.uid
                    )
                );

                unsubscribe = onSnapshot(
                    galleryQuery,
                    snapshot => {
                        if (cancelled) return;

                        const saved: SavedDrawing[] = [];

                        for (const document of snapshot.docs) {
                            const data = document.data();

                            try {
                                const strokes = JSON.parse(
                                    data.strokesJson
                                ) as DrawingStroke[];

                                if (!Array.isArray(strokes)) {
                                    continue;
                                }

                                saved.push({
                                    id: document.id,
                                    artistUid: data.artistUid,
                                    prompt: data.prompt,
                                    strokes,
                                    savedAt: data.savedAt,
                                });
                            } catch (err) {
                                console.error(
                                    "Invalid saved drawing",
                                    document.id,
                                    err
                                );
                            }
                        }

                        saved.sort((a, b) =>
                            (b.savedAt?.toMillis() ?? 0) -
                            (a.savedAt?.toMillis() ?? 0)
                        );

                        setDrawings(saved);
                        setLoading(false);
                        setError(false);
                    },
                    err => {
                        if (cancelled) return;

                        console.error(err);

                        setError(true);
                        setLoading(false);
                    }
                );
            } catch (err) {
                if (cancelled) return;

                console.error(err);

                setError(true);
                setLoading(false);
            }
        }

        void connect();

        return () => {
            cancelled = true;
            unsubscribe?.();
        };
    }, []);

    function formatDate(timestamp?: Timestamp) {
        if (!timestamp) return "";

        return timestamp.toDate().toLocaleDateString(
            language === "ru"
                ? "ru-RU"
                : "en-US",
            {
                year: "numeric",
                month: "long",
                day: "numeric",
            }
        );
    }

    return (
        <main className="dyl-page">
            <div className="dyl-shell">
                <header className="dyl-header">
                    <Link to="/draw-your-love">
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
                            onClick={() =>
                                changeLanguage("en")
                            }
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
                            onClick={() =>
                                changeLanguage("ru")
                            }
                        >
                            RU
                        </button>
                    </div>
                </header>

                <section className="dyl-card">
                    <div className="dyl-icon">
                        🖼️
                    </div>

                    <h1>{t.title}</h1>

                    {loading && (
                        <p className="dyl-lobby-message">
                            {t.loading}
                        </p>
                    )}

                    {error && (
                        <p
                            className="dyl-error"
                            role="alert"
                        >
                            {t.error}
                        </p>
                    )}

                    {!loading &&
                        !error &&
                        drawings.length === 0 && (
                            <p className="dyl-lobby-message">
                                {t.empty}
                            </p>
                        )}

                    {drawings.length > 0 && (
                        <>
                            <p className="dyl-gallery-count">
                                {t.count}: {drawings.length}
                            </p>

                            <div className="dyl-gallery-grid">
                                {drawings.map(drawing => (
                                    <article
                                        key={drawing.id}
                                        className="dyl-gallery-item"
                                    >
                                        <div className="dyl-gallery-art">
                                            <DrawYourLoveBoard
                                                strokes={drawing.strokes}
                                                color="#292823"
                                                brushWidth={5}
                                                enabled={false}
                                                onStrokeComplete={() => {}}
                                            />
                                        </div>

                                        <div className="dyl-gallery-details">
                                            <h3>
                                                {drawing.prompt[language]}
                                            </h3>

                                            <span>
                                                {drawing.artistUid === uid
                                                    ? t.you
                                                    : t.partner}
                                            </span>

                                            <time>
                                                {formatDate(
                                                    drawing.savedAt
                                                )}
                                            </time>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        </>
                    )}
                </section>
            </div>
        </main>
    );
}
