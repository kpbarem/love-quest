
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { doc, onSnapshot } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import {
    db,
    functions,
} from "../lib/firebase";

import {
    ensureWouldYouRatherHistory
} from "../lib/wyrHistory";
import "./WavelengthOnline.css";
import "./WouldYouRatherOnline.css";

type Language = "en" | "ru";
type Choice = "A" | "B";
type Category =
    | "random"
    | "funny"
    | "deep"
    | "romantic"
    | "spooky"
    | "impossible"
    | "flirty";

type Question = {
    id: string;
    a: string;
    b: string;
    category: string;
    predictedA?: number;
    explanation?: string;
    ru?: {
        a: string;
        b: string;
        explanation: string;
    };
};

type Room = {
    players: string[];
    hostUid: string;
    guestUid: string | null;
    status: "waiting" | "ready";
    round: number;
    category: Category;
    questionId: string | null;
    question?: Question;
    phase: "answering" | "reveal";
    answeredUids?: string[];
    revealedAnswers?: Record<string, Choice> | null;
    agreements?: number;
};

type RoomResponse = {
    roomId: string;
    playerNumber: number;
};

const createRoom = httpsCallable<
    undefined,
    RoomResponse
>(functions, "createWouldYouRatherRoom");

const joinRoom = httpsCallable<
    { roomId: string },
    RoomResponse
>(functions, "joinWouldYouRatherRoom");

const nextRound = httpsCallable<
    {
        roomId: string;
        category?: Category;
        expectedRound: number;
        expectedQuestionId: string | null;
    },
    {
        round: number;
        questionId: string;
    }
>(
    functions,
    "nextWouldYouRatherRound",
    { timeout: 190000 }
);

const submitAnswer = httpsCallable<
    {
        roomId: string;
        round: number;
        questionId: string;
        choice: Choice;
    },
    {
        accepted: boolean;
        revealed: boolean;
    }
>(functions, "submitWouldYouRatherAnswer");

type RussianTranslation = {
    a: string;
    b: string;
    explanation: string;
};

const translateQuestion = httpsCallable<
    { questionId: string },
    { ru: RussianTranslation }
>(functions, "translateWouldYouRather");

const categories: { id: Category; en: string; ru: string }[] = [
    { id: "random", en: "🎲 Random", ru: "🎲 Случайные" },
    { id: "funny", en: "😂 Funny", ru: "😂 Смешные" },
    { id: "deep", en: "🧠 Deep", ru: "🧠 Глубокие" },
    { id: "romantic", en: "❤️ Romantic", ru: "❤️ Романтика" },
    { id: "spooky", en: "👻 Spooky", ru: "👻 Жуткие" },
    { id: "impossible", en: "⚖️ Impossible", ru: "⚖️ Невозможные" },
    { id: "flirty", en: "🔥 Flirty", ru: "🔥 Флирт" },
];

const text = {
    en: {
        title: "Would You Rather?",
        intro: "Two players. One question. Two secret answers. ❤️",
        create: "Create Online Room",
        creating: "Creating room...",
        local: "Play Solo Instead",
        connecting: "Connecting to room...",
        waiting: "Waiting for your player",
        invite: "Send your invitation link to the other player.",
        copy: "Copy Invitation Link",
        copied: "Link Copied! ❤️",
        start: "Start Game",
        next: "Next Question →",
        question: "Would you rather...",
        round: "Round",
        agreement: "Agreements",
        answered: "Answer submitted!",
        waitingAnswer: "Waiting for the other player...",
        reveal: "Your Answers",
        same: "We agree!",
        different: "Different choices!",
        choose: "Choose your answer:",
        player1: "Player 1",
        player2: "Player 2",
        loading: "Working...",
        category: "Category",
        translation: "Russian translation isn't available yet.",
    },
    ru: {
        title: "Что бы ты выбрала?",
        intro: "Два игрока. Один вопрос. Два тайных ответа. ❤️",
        create: "Создать онлайн-комнату",
        creating: "Создаём комнату...",
        local: "Играть одной",
        connecting: "Подключаемся...",
        waiting: "Ждём второго игрока",
        invite: "Отправь ссылку-приглашение другому игроку.",
        copy: "Скопировать ссылку",
        copied: "Ссылка скопирована! ❤️",
        start: "Начать игру",
        next: "Следующий вопрос →",
        question: "Что бы ты выбрала?",
        round: "Раунд",
        agreement: "Совпадения",
        answered: "Ответ отправлен!",
        waitingAnswer: "Ждём ответа другого игрока...",
        reveal: "Ваши ответы",
        same: "Мы согласны!",
        different: "Разные ответы!",
        choose: "Выбери ответ:",
        player1: "Игрок 1",
        player2: "Игрок 2",
        loading: "Подождите...",
        category: "Категория",
        translation: "Русский перевод пока недоступен.",
    },
};

function errorMessage(error: unknown): string {
    if (error instanceof Error) return error.message;
    return "Something went wrong. Please try again.";
}

export default function WouldYouRatherOnline() {
    const { roomId } = useParams<{ roomId: string }>();
    const navigate = useNavigate();

    const [room, setRoom] = useState<Room | null>(null);
    const [playerNumber, setPlayerNumber] = useState<number | null>(null);
    const [language, setLanguage] = useState<Language>(() =>
        localStorage.getItem("lovequest-wyr-language") === "ru"
            ? "ru"
            : "en"
    );

    const [category, setCategory] = useState<Category>("random");
    const [loading, setLoading] = useState(Boolean(roomId));
    const [busy, setBusy] = useState(false);
    const [lockedAnswerKey, setLockedAnswerKey] =
        useState<string | null>(null);

    const answerLockRef = useRef<string | null>(null);
    const [error, setError] = useState("");
    const [copied, setCopied] = useState(false);
    const [translation, setTranslation] = useState<
        | {
            questionId: string;
            status: "ready";
            ru: RussianTranslation;
        }
        | {
            questionId: string;
            status: "error";
        }
        | null
    >(null);

    const t = text[language];

    function changeLanguage(next: Language) {
        setLanguage(next);
        localStorage.setItem("lovequest-wyr-language", next);
    }

    // Join the room and subscribe to live Firestore updates.
    useEffect(() => {
        if (!roomId) return;

        let cancelled = false;
        let unsubscribe: (() => void) | undefined;

        setRoom(null);
        setPlayerNumber(null);
        setLoading(true);
        setError("");

        async function connect() {
            try {
                await ensureWouldYouRatherHistory();

                if (cancelled) return;

                const result = await joinRoom({ roomId: roomId! });

                if (cancelled) return;

                setPlayerNumber(result.data.playerNumber);

                unsubscribe = onSnapshot(
                    doc(db, "wouldYouRatherRooms", roomId!),
                    snapshot => {
                        if (cancelled) return;

                        if (!snapshot.exists()) {
                            setError("Room not found.");
                            setLoading(false);
                            return;
                        }

                        const nextRoom = snapshot.data() as Room;
                        setRoom(nextRoom);
                        setCategory(nextRoom.category ?? "random");
                        setLoading(false);
                    },
                    err => {
                        if (cancelled) return;
                        console.error(err);
                        setError(errorMessage(err));
                        setLoading(false);
                    }
                );
            } catch (err) {
                if (cancelled) return;
                console.error(err);
                setError(errorMessage(err));
                setLoading(false);
            }
        }

        void connect();

        return () => {
            cancelled = true;
            unsubscribe?.();
        };
    }, [roomId]);


    const currentQuestionId = room?.questionId;

    const hasEmbeddedRussian = Boolean(
        room?.question?.ru?.a &&
        room?.question?.ru?.b
    );

    useEffect(() => {
        let cancelled = false;

        if (
            language !== "ru" ||
            !currentQuestionId ||
            hasEmbeddedRussian
        ) {
            return;
        }

        const questionId = currentQuestionId;

        translateQuestion({ questionId })
            .then(({ data }) => {
                if (!cancelled) {
                    setTranslation({
                        questionId,
                        status: "ready",
                        ru: data.ru,
                    });
                }
            })
            .catch(error => {
                console.error("Translation failed:", error);

                if (!cancelled) {
                    setTranslation({
                        questionId,
                        status: "error",
                    });
                }
            });

        return () => {
            cancelled = true;
        };
    }, [currentQuestionId, language, hasEmbeddedRussian]);



    async function handleCreate() {
        if (busy) return;

        setBusy(true);
        setError("");

        try {
            await ensureWouldYouRatherHistory();
            const result = await createRoom();

            navigate(`/would-you-rather/room/${result.data.roomId}`);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    }


    async function handleCopy() {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setCopied(true);
        } catch {
            setError("Could not copy the invitation link.");
        }
    }

    async function handleNext() {
        if (!roomId || busy) return;

        setBusy(true);
        setError("");

        try {
            if (!room) return;

            await nextRound({
                roomId,
                category,
                expectedRound: room.round,
                expectedQuestionId: room.questionId,
            });
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    }


    async function handleAnswer(choice: Choice) {
        if (
            !roomId ||
            !room ||
            !room.questionId ||
            !answerKey ||
            busy ||
            hasAnswered ||
            room.phase !== "answering" ||
            waitingForRussian ||
            answerLockRef.current === answerKey
        ) {
            return;
        }

        // Lock immediately, before any asynchronous work.
        answerLockRef.current = answerKey;
        setLockedAnswerKey(answerKey);

        setBusy(true);
        setError("");

        try {
            await submitAnswer({
                roomId,
                round: room.round,
                questionId: room.questionId,
                choice,
            });

            // Keep the answer locked even after the
            // request finishes successfully.
            // The next question has a different key.

        } catch (err) {
            console.error("WYR answer submission failed", {
                roomId,
                round: room.round,
                questionId: room.questionId,
                error: err,
            });

            // Unlock on failure so the player can retry.
            if (answerLockRef.current === answerKey) {
                answerLockRef.current = null;
            }

            setLockedAnswerKey(current =>
                current === answerKey ? null : current
            );

            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    }


    const myUid =
        room && playerNumber !== null
            ? room.players[playerNumber - 1]
            : undefined;

    const hasAnswered =
        myUid !== undefined &&
        (room?.answeredUids ?? []).includes(myUid);

    const question = room?.question;

    const answerKey =
        roomId &&
            room?.questionId &&
            question?.id === room.questionId
            ? `${roomId}:${room.round}:${room.questionId}`
            : null;

    const answerLocked =
        answerKey !== null &&
        lockedAnswerKey === answerKey;

    const currentTranslation =
        translation?.questionId === room?.questionId
            ? translation
            : null;

    const ru = hasEmbeddedRussian
        ? question?.ru
        : currentTranslation?.status === "ready"
            ? currentTranslation.ru
            : null;

    const translationError =
        currentTranslation?.status === "error";

    const hasRussian = Boolean(ru?.a && ru?.b);

    const waitingForRussian =
        language === "ru" &&
        Boolean(question) &&
        !hasRussian &&
        !translationError;

    const optionA = waitingForRussian
        ? "…"
        : language === "ru" && hasRussian
            ? ru?.a
            : question?.a;

    const optionB = waitingForRussian
        ? "…"
        : language === "ru" && hasRussian
            ? ru?.b
            : question?.b;

    // const explanation =
    //     language === "ru" && ru
    //         ? ru.explanation
    //         : question?.explanation;


    const isReveal = room?.phase === "reveal";

    const firstUid = room?.players[0];
    const secondUid = room?.players[1];

    const firstAnswer =
        firstUid && room?.revealedAnswers
            ? room.revealedAnswers[firstUid]
            : undefined;

    const secondAnswer =
        secondUid && room?.revealedAnswers
            ? room.revealedAnswers[secondUid]
            : undefined;

    const agreed =
        firstAnswer !== undefined &&
        secondAnswer !== undefined &&
        firstAnswer === secondAnswer;

    return (
        <main className="wave-online-page">
            <div className="wave-online-shell">
                <header className="wave-online-header">
                    <Link to="/arcade">
                        ← KEVANDRA ARCADE
                    </Link>

                    <div className="wyr-online-languages">
                        <button
                            className={language === "en" ? "active" : ""}
                            onClick={() => changeLanguage("en")}
                        >
                            EN
                        </button>
                        <button
                            className={language === "ru" ? "active" : ""}
                            onClick={() => changeLanguage("ru")}
                        >
                            RU
                        </button>
                    </div>
                </header>

                <section className="wave-online-card">
                    <div className="wave-online-icon">❤️</div>
                    <h1>{t.title}</h1>

                    {!roomId && (
                        <>
                            {/* <p>{t.intro}</p> */}

                            <button
                                className="wave-online-primary"
                                disabled={busy}
                                onClick={handleCreate}
                            >
                                {busy ? t.creating : t.create}
                            </button>

                            <Link
                                className="wave-online-secondary"
                                to="/would-you-rather"
                            >
                                {t.local}
                            </Link>
                        </>
                    )}

                    {roomId && loading && (
                        <p>{t.connecting}</p>
                    )}

                    {roomId && !loading && room?.status === "waiting" && (
                        <>
                            <h2>{t.waiting}</h2>
                            <p>{t.invite}</p>

                            <button
                                className="wave-online-primary"
                                onClick={handleCopy}
                            >
                                {copied ? t.copied : t.copy}
                            </button>

                            <div className="wave-online-status">
                                <span>{t.player1}</span>
                                <span>{t.player2}</span>
                            </div>
                        </>
                    )}

                    {roomId && !loading && room?.status === "ready" && (
                        <>
                            <div className="wave-online-player">
                                {language === "ru" ? "Вы — " : "You are "}
                                {playerNumber === 1 ? t.player1 : t.player2}
                            </div>

                            <div className="wyr-online-score">
                                <span>
                                    {t.round} {room.round}
                                </span>
                                <span>
                                    {t.agreement}: {room.agreements ?? 0}
                                </span>
                            </div>

                            {(!question || isReveal) && (
                                <div className="wyr-online-category">
                                    <label htmlFor="wyr-category">
                                        {t.category}
                                    </label>

                                    <select
                                        id="wyr-category"
                                        value={category}
                                        onChange={e =>
                                            setCategory(
                                                e.target.value as Category
                                            )
                                        }
                                    >
                                        {categories.map(item => (
                                            <option
                                                key={item.id}
                                                value={item.id}
                                            >
                                                {item[language]}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {!question && (
                                <>
                                    <p>
                                        {language === "ru"
                                            ? "Вы готовы?"
                                            : "Ready?"}
                                    </p>

                                    <button
                                        className="wave-online-primary"
                                        disabled={busy}
                                        onClick={handleNext}
                                    >
                                        {busy ? t.loading : t.start}
                                    </button>
                                </>
                            )}

                            {question && (
                                <div className="wyr-online-question">
                                    <h2>{t.question}</h2>

                                    {waitingForRussian && (
                                        <p className="wyr-online-hint">
                                            Переводим вопрос на русский...
                                        </p>
                                    )}

                                    {language === "ru" && translationError && (
                                        <p className="wyr-online-hint">
                                            Перевод недоступен. Показываем английский текст.
                                        </p>
                                    )}

                                    {/* {language === "ru" && !hasRussian && (
                                        <p className="wyr-online-hint">
                                            {t.translation}
                                        </p>
                                    )} */}

                                    <div className="wyr-online-choices">
                                        <button
                                            className="wyr-online-choice"
                                            disabled={
                                                busy ||
                                                hasAnswered ||
                                                answerLocked ||
                                                !answerKey ||
                                                room.phase !== "answering" ||
                                                waitingForRussian
                                            }
                                            onClick={() => handleAnswer("A")}
                                        >
                                            <strong>A</strong>
                                            <span>{optionA}</span>
                                        </button>

                                        <div className="wyr-online-or">
                                            {language === "ru" ? "ИЛИ" : "OR"}
                                        </div>

                                        <button
                                            className="wyr-online-choice"
                                            disabled={
                                                busy ||
                                                hasAnswered ||
                                                answerLocked ||
                                                !answerKey ||
                                                room.phase !== "answering" ||
                                                waitingForRussian
                                            }
                                            onClick={() => handleAnswer("B")}
                                        >
                                            <strong>B</strong>
                                            <span>{optionB}</span>
                                        </button>
                                    </div>

                                    {!isReveal && (
                                        <>
                                            <div className="wave-online-status">
                                                {room.players.map((uid, i) => (
                                                    <span key={uid}>
                                                        {(room.answeredUids ?? [])
                                                            .includes(uid)
                                                            ? "✅"
                                                            : "⏳"}{" "}
                                                        {i === 0
                                                            ? t.player1
                                                            : t.player2}
                                                    </span>
                                                ))}
                                            </div>

                                            {hasAnswered && (
                                                <p>{t.waitingAnswer}</p>
                                            )}
                                        </>
                                    )}

                                    {isReveal && (
                                        <div className="wyr-online-reveal">
                                            <h2>
                                                {agreed
                                                    ? t.same
                                                    : t.different}
                                            </h2>

                                            <div className="wyr-online-results">
                                                <div>
                                                    <span>
                                                        {playerNumber === 1
                                                            ? (language === "ru" ? "Вы" : "You")
                                                            : t.player1}
                                                    </span>
                                                    <strong>{firstAnswer}</strong>
                                                </div>

                                                <div>
                                                    <span>
                                                        {playerNumber === 2
                                                            ? (language === "ru" ? "Вы" : "You")
                                                            : t.player2}
                                                    </span>
                                                    <strong>{secondAnswer}</strong>
                                                </div>
                                            </div>

                                            <button
                                                className="wave-online-primary"
                                                disabled={busy}
                                                onClick={handleNext}
                                            >
                                                {busy ? t.loading : t.next}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    {error && (
                        <p className="wave-online-error" role="alert">
                            {error}
                        </p>
                    )}
                </section>
            </div>
        </main>
    );
}
