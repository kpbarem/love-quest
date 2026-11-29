import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";

import {
    ensureWouldYouRatherHistory
} from "../lib/wyrHistory";
import "./WouldYouRather.css";

const categories = [
    { id: "random", label: "Random mix", emoji: "🎲" },
    { id: "funny", label: "Funny & absurd", emoji: "😂" },
    { id: "deep", label: "Deep/philosophical", emoji: "🧠" },
    { id: "romantic", label: "Romantic", emoji: "❤️" },
    { id: "spooky", label: "Spooky", emoji: "👻" },
    { id: "impossible", label: "Impossible choices", emoji: "⚖️" },
    { id: "flirty", label: "Flirty", emoji: "🔥" },
] as const;




type Language = "en" | "ru";

const LANGUAGE_KEY = "lovequest-wyr-language";

const translations = {
    en: {
        back: "← KEVANDRA ARCADE",
        title: "WOULD YOU RATHER?",
        subtitle: "Choose your answer. Defend your answer. Repeat forever. ❤️",
        question: "Would you rather...",
        save: "♡ Save",
        saved: "❤️ Saved",
        removeFavorite: "Remove favorite",
        saveFavorite: "Save favorite",
        predictionTitle: "🔮 The AI predicts...",
        disclaimer: "Illustrative estimates, not real survey results.",
        option: "Option",
        reveal: "🔮 Reveal AI Predictions",
        next: "Next Question →",
        loading: "Loading questions... 🦇",
        loadingDescription: "Checking our shared question library...",
        empty: "All questions explored! 🦇",
        retry: "Try Again",
        generating: "✨ Creating fresh questions with AI...",
        translating: "Translating into Russian...",
        translationError: "Russian translation unavailable. Showing English.",
        categories: {
            random: "Random mix",
            funny: "Funny & absurd",
            deep: "Deep/philosophical",
            romantic: "Romantic",
            spooky: "Spooky",
            impossible: "Impossible choices",
            flirty: "Flirty",
        },
    },
    ru: {
        back: "← АРКАДА KEVANDRA",
        title: "ЧТО БЫ ТЫ ВЫБРАЛА?",
        subtitle: "Выбирай, объясняй свой выбор и веселись! ❤️",
        question: "Что бы ты выбрала?",
        save: "♡ Сохранить",
        saved: "❤️ Сохранено",
        removeFavorite: "Убрать из избранного",
        saveFavorite: "Добавить в избранное",
        predictionTitle: "🔮 Прогноз ИИ...",
        disclaimer: "Примерные оценки ИИ, а не результаты реального опроса.",
        option: "Вариант",
        reveal: "🔮 Показать прогноз ИИ",
        next: "Следующий вопрос →",
        loading: "Загружаем вопросы... 🦇",
        loadingDescription: "Проверяем нашу коллекцию вопросов...",
        empty: "Все вопросы закончились! 🦇",
        retry: "Попробовать снова",
        generating: "✨ ИИ придумывает новые вопросы...",
        translating: "Переводим на русский...",
        translationError: "Перевод недоступен. Показываем английский текст.",
        categories: {
            random: "Случайные",
            funny: "Смешные и абсурдные",
            deep: "Глубокие и философские",
            romantic: "Романтика",
            spooky: "Жуткие",
            impossible: "Невозможный выбор",
            flirty: "Флирт",
        },
    },
} as const;



type Category = (typeof categories)[number]["id"];
type SpecificCategory = Exclude<Category, "random">;
type Choice = "A" | "B";
type Question = {
    id: string;
    category: SpecificCategory;
    a: string;
    b: string;
    predictedA: number;
    explanation: string;
    ru?: {
        a: string;
        b: string;
        explanation: string;
    };
};
type GenerationResult = { questions: Question[]; count: number };

const specificCategories: SpecificCategory[] = [
    "funny", "deep", "romantic", "spooky", "impossible", "flirty",
];
const SEEN_KEY = "lovequest-wyr-seen-v1";
const FAVORITES_KEY = "lovequest-wyr-favorites";

function readIds(key: string): string[] {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];
    } catch {
        return [];
    }
}


const generate = httpsCallable<{ category: SpecificCategory }, GenerationResult>(
    functions, "generateWouldYouRather", { timeout: 120000 }
);


const QUESTION_BATCH_SIZE = 5;

const nextSoloQuestion = httpsCallable<
    {
        category: Category;
        legacySeenIds: string[];
        batchSize: number;
    },
    {
        question: Question | null;
        questions: Question[];
    }
>(
    functions,
    "nextSoloWouldYouRatherQuestion",
    { timeout: 60000 }
);


type Translation = {
    a: string;
    b: string;
    explanation: string;
};

const translateQuestion = httpsCallable<
    { questionId: string },
    { ru: Translation }
>(
    functions,
    "translateWouldYouRather",
    { timeout: 60000 }
);

export default function WouldYouRather() {
    const [category, setCategory] = useState<Category>("random");
    const [language, setLanguage] = useState<Language>(() => {
        try {
            return localStorage.getItem(LANGUAGE_KEY) === "ru" ? "ru" : "en";
        } catch {
            return "en";
        }
    });

    const t = translations[language];
    const [question, setQuestion] = useState<Question | null>(null);
    const [answer, setAnswer] = useState<Choice | null>(null);
    const [revealed, setRevealed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [error, setError] = useState("");
    const [reload, setReload] = useState(0);
    const [favorites, setFavorites] = useState<string[]>(() => readIds(FAVORITES_KEY));
    const [translation, setTranslation] = useState<Translation | null>(null);
    const [translating, setTranslating] = useState(false);
    const [translationError, setTranslationError] = useState(false);
    const seenRef = useRef<Set<string>>(new Set(readIds(SEEN_KEY)));
    const questionQueuesRef = useRef<
        Map<Category, Question[]>
    >(new Map());

    const generatingRef = useRef(false);
    const attemptedRef = useRef<Set<SpecificCategory>>(new Set());

    const generateFor = useCallback(async (target: SpecificCategory): Promise<boolean> => {
        if (generatingRef.current || attemptedRef.current.has(target)) return false;
        generatingRef.current = true;
        attemptedRef.current.add(target);
        setGenerating(true);
        try {
            await generate({ category: target });
            return true;
        } catch (e) {
            console.error("Question generation failed", e);
            return false;
        } finally {
            generatingRef.current = false;
            setGenerating(false);
        }
    }, []);

    useEffect(() => {
        try {
            localStorage.setItem(LANGUAGE_KEY, language);
        } catch {
            // Storage may be unavailable.
        }
    }, [language]);



    useEffect(() => {
        let cancelled = false;

        async function load() {
            setLoading(true);
            setError("");
            setQuestion(null);
            setAnswer(null);
            setRevealed(false);

            try {
                await ensureWouldYouRatherHistory();

                if (cancelled) return;

                // Check whether this category already
                // has questions cached locally.
                const cached =
                    questionQueuesRef.current.get(category);

                if (cached && cached.length > 0) {
                    setQuestion(cached.shift()!);
                    return;
                }

                const request = {
                    category,
                    legacySeenIds: [...seenRef.current],
                    batchSize: QUESTION_BATCH_SIZE,
                };

                let result = await nextSoloQuestion(request);
                let batch = result.data.questions;

                if (cancelled) return;

                // Generate new questions only when no
                // unseen questions remain in Firestore.
                if (batch.length === 0) {
                    const target = category === "random"
                        ? specificCategories.find(
                            c => !attemptedRef.current.has(c)
                        )
                        : category;

                    if (target) {
                        const generated = await generateFor(target);

                        if (cancelled) return;

                        if (generated) {
                            result = await nextSoloQuestion(request);
                            batch = result.data.questions;
                        }
                    }
                }

                if (cancelled) return;

                if (batch.length === 0) {
                    setError(
                        "You've seen every available question " +
                        "in this category. Try another category " +
                        "or come back later."
                    );
                    return;
                }

                // Display the first question immediately.
                const [first, ...remaining] = batch;

                // Cache the remaining questions.
                questionQueuesRef.current.set(
                    category,
                    remaining
                );

                setQuestion(first);

            } catch (e) {
                console.error("Could not load question", e);

                if (!cancelled) {
                    setError(
                        "Couldn't load a question. Please try again."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        void load();

        return () => {
            cancelled = true;
        };
    }, [category, reload, generateFor]);




    const selectedCategory = categories.find(c => c.id === category)!;
    const isFavorite = question ? favorites.includes(question.id) : false;

    useEffect(() => {
        let cancelled = false;

        setTranslation(null);
        setTranslationError(false);
        setTranslating(false);

        if (!question || language !== "ru" || question.ru) {
            return;
        }

        setTranslating(true);

        translateQuestion({ questionId: question.id })
            .then(({ data }) => {
                if (!cancelled) setTranslation(data.ru);
            })
            .catch((error) => {
                console.error("Translation failed", error);
                if (!cancelled) setTranslationError(true);
            })
            .finally(() => {
                if (!cancelled) setTranslating(false);
            });

        return () => {
            cancelled = true;
        };
    }, [question, language]);
    const ru = question?.ru ?? translation;

    const waitingForRussian =
        language === "ru" && !!question && !ru && !translationError;

    const displayedQuestion =
        language === "ru" && ru ? ru : question;

    function changeCategory(next: Category) {
        if (next === category) return;
        setCategory(next);
    }


    function nextQuestion() {
        setAnswer(null);
        setRevealed(false);

        const cached =
            questionQueuesRef.current.get(category);

        if (cached && cached.length > 0) {
            setQuestion(cached.shift()!);
            return;
        }

        // Cache exhausted. Retrieve another batch.
        setQuestion(null);
        setReload(n => n + 1);
    }


    function toggleFavorite() {
        if (!question) return;
        const next = isFavorite
            ? favorites.filter(id => id !== question.id)
            : [...favorites, question.id];
        setFavorites(next);
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    }

    return (
        <main className="wyr-page">
            <div className="wyr-shell">
                <header className="wyr-header">
                    <Link to="/arcade" className="wyr-home">{t.back}</Link>
                    <div className="wyr-header-actions">
                        <span className="wyr-brand">🦇 KEVANDRA</span>

                        <div className="wyr-language-switch" aria-label="Language">
                            <button
                                type="button"
                                className={language === "en" ? "active" : ""}
                                onClick={() => setLanguage("en")}
                                aria-pressed={language === "en"}
                            >
                                EN
                            </button>

                            <button
                                type="button"
                                className={language === "ru" ? "active" : ""}
                                onClick={() => setLanguage("ru")}
                                aria-pressed={language === "ru"}
                            >
                                RU
                            </button>
                        </div>
                    </div>
                </header>
                <section className="wyr-intro">
                    <h1>{t.title}</h1>
                    <p>{t.subtitle}</p>

                    <Link
                        to="/would-you-rather/online"
                        className="wyr-online-link"
                    >
                        🌐 {language === "ru"
                            ? "Играть вместе онлайн"
                            : "Play Together Online"}
                    </Link>
                </section>
                <section className="wyr-categories" aria-label="Question categories">
                    {categories.map(c => (
                        <button type="button" key={c.id}
                            className={`wyr-category ${category === c.id ? "active" : ""}`}
                            onClick={() => changeCategory(c.id)} aria-pressed={category === c.id}>
                            {c.emoji} {t.categories[c.id]}
                        </button>
                    ))}
                </section>
                {question ? (
                    <section className="wyr-card" key={question.id}>
                        <div className="wyr-card-top">
                            <span>{selectedCategory.emoji} {t.categories[selectedCategory.id]}</span>
                            <button type="button" className="wyr-favorite" onClick={toggleFavorite}
                                aria-label={isFavorite ? t.removeFavorite : t.saveFavorite}>
                                {isFavorite ? t.saved : t.save}
                            </button>
                        </div>
                        <h2>{t.question}</h2>
                        {language === "ru" && translating && (
                            <p className="wyr-translation-status">{t.translating}</p>
                        )}

                        {language === "ru" && translationError && !ru && (
                            <p className="wyr-translation-status">{t.translationError}</p>
                        )}
                        {waitingForRussian ? (
                            <div className="wyr-translation-loading" aria-live="polite">
                                <span className="wyr-translation-spinner" />
                                <p>Переводим вопрос на русский... 🇷🇺</p>
                            </div>
                        ) : (
                            <div className="wyr-options">
                                {(["A", "B"] as const).map(choice => (
                                    <button type="button" key={choice}
                                        className={`wyr-option ${answer === choice ? "selected" : ""}`}
                                        onClick={() => { setAnswer(choice); setRevealed(false); }}
                                        disabled={language === "ru" && translating}
                                        aria-pressed={answer === choice}>
                                        <span className="wyr-option-letter">{choice}</span>
                                        <span>
                                            {choice === "A" ? displayedQuestion?.a : displayedQuestion?.b}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                        {revealed ? (
                            <div className="wyr-results">
                                <h3>{t.predictionTitle}</h3>
                                <p className="wyr-disclaimer">{t.disclaimer}.</p>
                                {(["A", "B"] as const).map(choice => {
                                    const percent = choice === "A" ? question.predictedA : 100 - question.predictedA;
                                    return (
                                        <div className="wyr-result" key={choice}>
                                            <div className="wyr-result-label"><span>{t.option} {choice}</span><strong>{percent}%</strong></div>
                                            <div className="wyr-bar"><div
                                                className={`wyr-bar-fill option-${choice.toLowerCase()}`}
                                                style={{ width: `${percent}%` }} /></div>
                                        </div>
                                    );
                                })}
                                <p className="wyr-explanation">
                                    💭 {displayedQuestion?.explanation}
                                </p>
                            </div>
                        ) : (
                            <button type="button" className="wyr-reveal" disabled={!answer}
                                onClick={() => setRevealed(true)}>{t.reveal}</button>
                        )}
                        <button type="button" className="wyr-next" onClick={nextQuestion}>{t.next}</button>
                    </section>
                ) : (
                    <section className="wyr-card wyr-empty" aria-live="polite">
                        <h2>{loading ? t.loading : t.empty}</h2>
                        <p>{loading ? t.loadingDescription : error}</p>
                        {!loading && <button type="button" className="wyr-next"
                            onClick={() => { attemptedRef.current.clear(); setReload(n => n + 1); }}>
                            {t.retry}
                        </button>}
                    </section>
                )}
                {generating && <p className="wyr-footer">{t.generating}</p>}
            </div>
        </main>
    );
}
